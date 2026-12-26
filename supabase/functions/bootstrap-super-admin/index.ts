import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = (origin: string) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});

function readClaims(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid session token.');
  const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const decoded = atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='));
  return JSON.parse(decoded) as Record<string, unknown>;
}

Deno.serve(async (request: Request) => {
  const allowedOrigins = new Set(
    (Deno.env.get('ADMIN_ALLOWED_ORIGINS') ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
  // Explicit production origin for the Backbench custom domain.
  allowedOrigins.add('https://backbench.siketechnologies.com');
  const requestOrigin = request.headers.get('origin') ?? '';
  if (!requestOrigin || !allowedOrigins.has(requestOrigin)) {
    return new Response('Origin not allowed.', { status: 403 });
  }
  const headers = corsHeaders(requestOrigin);
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return new Response('Method not allowed.', { status: 405, headers });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const clerkSecretKey = Deno.env.get('CLERK_SECRET_KEY');
  const ownerEmail = Deno.env.get('OWNER_EMAIL')?.trim().toLowerCase();
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !clerkSecretKey || !ownerEmail) {
    return Response.json({ error: 'Owner bootstrap is not configured.' }, { status: 503, headers });
  }

  const authorization = request.headers.get('authorization') ?? '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return Response.json({ error: 'A Clerk session is required.' }, { status: 401, headers });

  try {
    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: accountStatus, error: accountError } = await userClient.rpc('my_account_status');
    if (accountError || !accountStatus?.profile_id || accountStatus.suspended) {
      return Response.json({ error: 'A valid, active Clerk identity is required.' }, { status: 401, headers });
    }

    const claims = readClaims(match[1]);
    if (
      typeof claims.iss !== 'string'
      || typeof claims.sub !== 'string'
      || claims.role !== 'authenticated'
      || claims.exp !== undefined && Number(claims.exp) <= Math.floor(Date.now() / 1000)
    ) {
      return Response.json({ error: 'A valid, active Clerk identity is required.' }, { status: 401, headers });
    }

    const clerkResponse = await fetch(
      `https://api.clerk.com/v1/users/${encodeURIComponent(claims.sub)}`,
      { headers: { Authorization: `Bearer ${clerkSecretKey}` } },
    );
    if (!clerkResponse.ok) {
      return Response.json({ error: 'Unable to verify the configured owner identity.' }, { status: 502, headers });
    }

    const clerkUser = await clerkResponse.json();
    const primaryEmail = Array.isArray(clerkUser.email_addresses)
      ? clerkUser.email_addresses.find(
        (email: { id?: string }) => email.id === clerkUser.primary_email_address_id,
      )
      : null;
    if (
      !primaryEmail
      || primaryEmail.verification?.status !== 'verified'
      || typeof primaryEmail.email_address !== 'string'
      || primaryEmail.email_address.trim().toLowerCase() !== ownerEmail
    ) {
      return Response.json({ bootstrapped: false }, { status: 200, headers });
    }

    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: profileId, error: bootstrapError } = await serviceClient.rpc('bootstrap_super_admin', {
      p_issuer: claims.iss,
      p_subject: claims.sub,
    });
    if (bootstrapError) {
      return Response.json({ error: 'The verified owner could not be assigned.' }, { status: 409, headers });
    }

    return Response.json({ bootstrapped: true, profile_id: profileId }, { status: 200, headers });
  } catch {
    return Response.json({ error: 'Owner identity verification failed.' }, { status: 500, headers });
  }
});
