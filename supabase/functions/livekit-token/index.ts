import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AccessToken } from 'https://esm.sh/livekit-server-sdk@2.20.1';

const allowedOrigins = (Deno.env.get('LIVEKIT_ALLOWED_ORIGINS') ?? Deno.env.get('ADMIN_ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
allowedOrigins.push('https://backbench.siketechnologies.com');

function corsHeaders(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('origin') ?? '';
  const isLocalDevelopment = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const isPagesPreview = (() => {
    try { return new URL(origin).hostname.endsWith('.pages.dev'); } catch { return false; }
  })();
  if (!origin || (!allowedOrigins.includes(origin) && !isLocalDevelopment && !isPagesPreview)) {
    return new Response('Origin not allowed.', { status: 403 });
  }

  const headers = corsHeaders(origin);
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed.' }, { status: 405, headers });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const publishableKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  const livekitUrl = Deno.env.get('LIVEKIT_URL');
  const livekitApiKey = Deno.env.get('LIVEKIT_API_KEY');
  const livekitApiSecret = Deno.env.get('LIVEKIT_API_SECRET');
  if (!supabaseUrl || !publishableKey || !livekitUrl || !livekitApiKey || !livekitApiSecret) {
    return Response.json({ error: 'LiveKit calling is not configured on the server.' }, { status: 503, headers });
  }
  if (!/^wss:\/\//.test(livekitUrl)) {
    return Response.json({ error: 'LIVEKIT_URL must be a secure wss:// URL.' }, { status: 503, headers });
  }

  const authorization = request.headers.get('authorization') ?? '';
  if (!/^Bearer\s+\S+/i.test(authorization)) {
    return Response.json({ error: 'A signed-in account is required.' }, { status: 401, headers });
  }

  try {
    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: authorization } },
    });

    // This RPC validates the Clerk-issued JWT through the project's configured
    // third-party identity mapping and returns the corresponding profile ID.
    const { data: account, error: accountError } = await userClient.rpc('my_account_status');
    if (accountError || !account?.profile_id || account.suspended) {
      return Response.json({ error: 'Your account is not authorized to join calls.' }, { status: 401, headers });
    }

    const body = await request.json().catch(() => ({}));
    const callId = typeof body.callId === 'string' ? body.callId : '';
    if (!/^[0-9a-f-]{36}$/i.test(callId)) {
      return Response.json({ error: 'A valid call ID is required.' }, { status: 400, headers });
    }

    const { data: call, error: callError } = await userClient
      .from('call_sessions')
      .select('id, conversation_id, caller_id, callee_id, call_type, status, room_name')
      .eq('id', callId)
      .maybeSingle();

    if (
      callError
      || !call
      || ![call.caller_id, call.callee_id].includes(account.profile_id)
      || call.status !== 'active'
    ) {
      return Response.json({ error: 'This call is unavailable or you are not a participant.' }, { status: 403, headers });
    }

    const accessToken = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: account.profile_id,
      ttl: '10m',
    });
    accessToken.addGrant({
      roomJoin: true,
      room: call.room_name,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return Response.json({
      serverUrl: livekitUrl,
      token: await accessToken.toJwt(),
      callType: call.call_type,
    }, { status: 200, headers });
  } catch {
    return Response.json({ error: 'Unable to authorize this call right now.' }, { status: 500, headers });
  }
});
