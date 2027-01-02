import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  S3Client,
} from 'npm:@aws-sdk/client-s3@3';
import { getSignedUrl } from 'npm:@aws-sdk/s3-request-presigner@3';
import { PutObjectCommand, GetObjectCommand } from 'npm:@aws-sdk/client-s3@3';

export const corsHeaders = (origin: string) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
});

export function originAllowed(origin: string): boolean {
  const configured = (Deno.env.get('STORAGE_ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  // Cloudflare Pages production and preview hosts for this Scholar project.
  // Every function still verifies the signed-in profile and permissions.
  const trustedProductionOrigins = new Set([
    'https://scholar-65q.pages.dev',
    'https://backbench.siketechnologies.com',
  ]);
  const scholarPagesPreview = origin.startsWith('https://')
    && origin.endsWith('.scholar-65q.pages.dev');
  return trustedProductionOrigins.has(origin)
    || scholarPagesPreview
    || configured.includes(origin);
}

export function jsonResponse(
  body: unknown,
  status: number,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

export function getAuthorization(request: Request): string | null {
  const match = (request.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
}

export async function getAuthenticatedProfile(
  request: Request,
): Promise<{ supabaseUrl: string; anonKey: string; serviceRoleKey: string; profileId: string; access: any; authorization: string }> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    throw new Error('Supabase storage configuration is missing.');
  }
  const authorization = getAuthorization(request);
  if (!authorization) throw new Error('A verified session is required.');

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${authorization}` } },
  });
  const [{ data: profileId, error: profileError }, { data: access, error: accessError }] =
    await Promise.all([
      userClient.rpc('current_profile_id'),
      userClient.rpc('my_platform_access'),
    ]);
  if (profileError || accessError || typeof profileId !== 'string') {
    throw new Error('A verified active profile is required.');
  }
  if (!access || typeof access !== 'object') {
    throw new Error('Unable to verify account permissions.');
  }
  return { supabaseUrl, anonKey, serviceRoleKey, profileId, access, authorization };
}

export function createServiceClient(supabaseUrl: string, serviceRoleKey: string): SupabaseClient {
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function getB2Config() {
  const keyId = Deno.env.get('B2_KEY_ID');
  const applicationKey = Deno.env.get('B2_APPLICATION_KEY');
  const bucketName = Deno.env.get('B2_BUCKET_NAME');
  const endpoint = Deno.env.get('B2_ENDPOINT');
  const region = Deno.env.get('B2_REGION');
  if (!keyId || !applicationKey || !bucketName || !endpoint || !region) {
    throw new Error('Backblaze storage is not configured.');
  }
  return { keyId, applicationKey, bucketName, endpoint, region };
}

export function createS3Client() {
  const config = getB2Config();
  return {
    config,
    client: new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.keyId,
        secretAccessKey: config.applicationKey,
      },
    }),
  };
}

export async function createPutUrl(
  key: string,
  mimeType: string,
  expiresIn = 300,
): Promise<string> {
  const { client, config } = createS3Client();
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      ContentType: mimeType,
    }),
    { expiresIn },
  );
}

export async function createGetUrl(key: string, expiresIn = 300, contentType?: string): Promise<string> {
  const { client, config } = createS3Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      ResponseContentDisposition: 'inline',
      ...(contentType ? { ResponseContentType: contentType } : {}),
    }),
    { expiresIn },
  );
}

export async function headObject(key: string) {
  const { client, config } = createS3Client();
  return client.send(new HeadObjectCommand({ Bucket: config.bucketName, Key: key }));
}

export async function deleteObject(key: string) {
  const { client, config } = createS3Client();
  await client.send(new DeleteObjectCommand({ Bucket: config.bucketName, Key: key }));
}

export function sanitizeFilename(filename: string): string {
  const base = filename.normalize('NFKC').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 160).replace(/^\.+/, '') || 'file';
}
