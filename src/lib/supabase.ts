import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

function isAllowedSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' ||
      (import.meta.env.DEV &&
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(url.hostname))
    );
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = Boolean(
  supabaseAnonKey && isAllowedSupabaseUrl(supabaseUrl),
);

let client: SupabaseClient | null = null;

let accessTokenProvider: () => Promise<string | null> = async () => null;

export function setSupabaseAccessTokenProvider(
  provider: (() => Promise<string | null>) | null,
): void {
  accessTokenProvider = provider ?? (async () => null);
}

function createSupabaseClient(): SupabaseClient {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    accessToken: () => accessTokenProvider(),
  });
}

export { createSupabaseClient };

if (isSupabaseConfigured) {
  client = createSupabaseClient();
}

export const supabase = client;

export type StorageBucketName =
  | 'profile-images'
  | 'notes'
  | 'question-papers'
  | 'resources'
  | 'certificates'
  | 'verification-proofs'
  | 'project-images';

export async function uploadFileToBucket(
  bucket: StorageBucketName,
  userId: string,
  file: File,
): Promise<{ path: string; url: string }> {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }

  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${userId}/${Date.now()}_${sanitizedName}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  if (bucket === 'verification-proofs' || bucket === 'certificates') {
    const { data: signedData, error: signedError } = await supabase.storage
      .from(bucket)
      .createSignedUrl(filePath, 60 * 60 * 24 * 7);

    if (signedError || !signedData?.signedUrl) {
      return { path: filePath, url: filePath };
    }
    return { path: filePath, url: signedData.signedUrl };
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return { path: filePath, url: data.publicUrl };
}
