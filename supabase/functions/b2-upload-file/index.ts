import {
  PutObjectCommand,
} from 'npm:@aws-sdk/client-s3@3';
import {
  corsHeaders,
  createS3Client,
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
const MAX_SIZE = 15 * 1024 * 1024;
const CATEGORIES = new Set(['notes', 'question-papers', 'unit-papers', 'resources']);

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const headers = corsHeaders(origin);
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405, headers);
  if (!origin || !originAllowed(origin)) return jsonResponse({ error: 'Origin not allowed.' }, 403, headers);

  let storageFileId: string | null = null;
  let objectKey: string | null = null;
  let service: ReturnType<typeof createServiceClient> | null = null;
  try {
    const auth = await getAuthenticatedProfile(request);
    const form = await request.formData();
    const file = form.get('file');
    const category = form.get('category');
    if (!(file instanceof File)) return jsonResponse({ error: 'Select a file to upload.' }, 400, headers);
    if (typeof category !== 'string' || !CATEGORIES.has(category)) {
      return jsonResponse({ error: 'Invalid educational file category.' }, 400, headers);
    }
    const fileName = file.name.trim();
    const mimeType = file.type.trim().toLowerCase();
    if (!fileName || fileName.length > 160) return jsonResponse({ error: 'Invalid file name.' }, 400, headers);
    if (!MIME_TYPES.has(mimeType)) return jsonResponse({ error: 'Unsupported file type.' }, 400, headers);
    if (file.size <= 0 || file.size > MAX_SIZE) {
      return jsonResponse({ error: 'File must be between 1 byte and 15 MB.' }, 400, headers);
    }

    const b2 = getB2Config();
    const fileId = crypto.randomUUID();
    storageFileId = fileId;
    objectKey = `${category}/${auth.profileId}/${fileId}/${sanitizeFilename(fileName)}`;
    service = createServiceClient(auth.supabaseUrl, auth.serviceRoleKey);

    const { data: storageFile, error: insertError } = await service
      .from('storage_files')
      .insert({
        id: fileId,
        provider: 'backblaze',
        bucket_name: b2.bucketName,
        object_key: objectKey,
        original_filename: fileName,
        mime_type: mimeType,
        file_size: file.size,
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

    const { client } = createS3Client();
    const bytes = new Uint8Array(await file.arrayBuffer());
    await client.send(new PutObjectCommand({
      Bucket: b2.bucketName,
      Key: objectKey,
      Body: bytes,
      ContentType: mimeType,
      ContentLength: file.size,
    }));

    const { error: updateError } = await service
      .from('storage_files')
      .update({ upload_status: 'VERIFIED' })
      .eq('id', fileId)
      .eq('uploaded_by', auth.profileId);
    if (updateError) {
      return jsonResponse({ error: 'File reached storage, but its verification record could not be saved. Contact support before retrying.' }, 500, headers);
    }

    return jsonResponse({
      verified: true,
      provider: 'backblaze',
      storage_file_id: fileId,
      object_key: objectKey,
      file_name: fileName,
      file_size: file.size,
      mime_type: mimeType,
    }, 200, headers);
  } catch (error) {
    if (service && storageFileId) {
      await service.from('storage_files').update({ upload_status: 'FAILED' }).eq('id', storageFileId);
    }
    const message = error instanceof Error ? error.message : 'File upload failed.';
    if (message.includes('not configured') || message.includes('configuration')) {
      return jsonResponse({ error: message }, 503, headers);
    }
    if (message.includes('session') || message.includes('profile') || message.includes('permissions')) {
      return jsonResponse({ error: 'Authentication or authorization failed.' }, 401, headers);
    }
    console.error('b2-upload-file failed', { storageFileId, objectKey, message });
    return jsonResponse({ error: 'Backblaze could not store the file. Check storage credentials, bucket permissions, and available space.' }, 502, headers);
  }
});
