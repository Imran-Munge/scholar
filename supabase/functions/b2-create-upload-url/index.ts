import {
  corsHeaders,
  createPutUrl,
  createServiceClient,
  getAuthenticatedProfile,
  getB2Config,
  jsonResponse,
  originAllowed,
  sanitizeFilename,
} from '../_shared/b2.ts';

const MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const headers = corsHeaders(origin);
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405, headers);
  if (!origin || !originAllowed(origin)) return jsonResponse({ error: 'Origin not allowed.' }, 403, headers);

  try {
    const auth = await getAuthenticatedProfile(request);
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request.' }, 400, headers);
    }

    const category = body.category;
    const fileName = typeof body.file_name === 'string' ? body.file_name : '';
    const mimeType = typeof body.mime_type === 'string' ? body.mime_type : '';
    const fileSize = typeof body.file_size === 'number' ? body.file_size : 0;
    if (
      typeof category !== 'string'
      || !['notes', 'question-papers', 'unit-papers', 'resources'].includes(category)
    ) {
      return jsonResponse({ error: 'Invalid educational file category.' }, 400, headers);
    }
    if (!fileName.trim() || fileName.length > 160) {
      return jsonResponse({ error: 'Invalid file name.' }, 400, headers);
    }
    if (!MIME_TYPES.has(mimeType)) {
      return jsonResponse({ error: 'Invalid file MIME type.' }, 400, headers);
    }
    if (!Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > 15 * 1024 * 1024) {
      return jsonResponse({ error: 'Invalid or oversized file.' }, 400, headers);
    }

    const b2 = getB2Config();
    const fileId = crypto.randomUUID();
    const objectKey = `${category}/${auth.profileId}/${fileId}/${sanitizeFilename(fileName)}`;
    const service = createServiceClient(auth.supabaseUrl, auth.serviceRoleKey);
    const { data: storageFile, error: insertError } = await service
      .from('storage_files')
      .insert({
        id: fileId,
        provider: 'backblaze',
        bucket_name: b2.bucketName,
        object_key: objectKey,
        original_filename: fileName,
        mime_type: mimeType,
        file_size: fileSize,
        uploaded_by: auth.profileId,
        category,
        upload_status: 'PENDING',
        moderation_status: 'pending',
      })
      .select('id')
      .single();
    if (insertError || !storageFile) {
      return jsonResponse({ error: 'Unable to register pending upload.' }, 500, headers);
    }

    const uploadUrl = await createPutUrl(objectKey, mimeType, 300);
    return jsonResponse({
      storage_file_id: storageFile.id,
      object_key: objectKey,
      upload_url: uploadUrl,
      expires_in: 300,
      bucket_name: b2.bucketName,
      provider: 'backblaze',
    }, 200, headers);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Storage authorization failed.';
    if (message.includes('not configured') || message.includes('configuration')) {
      return jsonResponse({ error: message }, 503, headers);
    }
    if (message.includes('session') || message.includes('profile') || message.includes('permissions')) {
      return jsonResponse({ error: 'Authentication or authorization failed.' }, 401, headers);
    }
    return jsonResponse({ error: 'Unable to authorize upload.' }, 500, headers);
  }
});
