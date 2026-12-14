import {
  corsHeaders,
  createServiceClient,
  getAuthenticatedProfile,
  headObject,
  jsonResponse,
  originAllowed,
} from '../_shared/b2.ts';

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const headers = corsHeaders(origin);
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405, headers);
  if (!origin || !originAllowed(origin)) return jsonResponse({ error: 'Origin not allowed.' }, 403, headers);

  try {
    const auth = await getAuthenticatedProfile(request);
    const body = await request.json();
    const storageFileId = typeof body.storage_file_id === 'string' ? body.storage_file_id : '';
    const objectKey = typeof body.object_key === 'string' ? body.object_key : '';
    const expectedSize = typeof body.expected_size === 'number' ? body.expected_size : null;
    const expectedMime = typeof body.expected_mime_type === 'string' ? body.expected_mime_type : null;
    if (!storageFileId || !objectKey) {
      return jsonResponse({ error: 'Invalid verification metadata.' }, 400, headers);
    }

    const service = createServiceClient(auth.supabaseUrl, auth.serviceRoleKey);
    const { data: record, error: recordError } = await service
      .from('storage_files')
      .select('id, uploaded_by, object_key, file_size, mime_type')
      .eq('id', storageFileId)
      .maybeSingle();
    if (recordError || !record) {
      return jsonResponse({ error: 'Upload metadata not found.' }, 404, headers);
    }
    if (record.uploaded_by !== auth.profileId || record.object_key !== objectKey) {
      return jsonResponse({ error: 'Upload ownership verification failed.' }, 403, headers);
    }

    let head;
    try {
      head = await headObject(objectKey);
    } catch {
      const { error: failedError } = await service
        .from('storage_files')
        .update({ upload_status: 'FAILED' })
        .eq('id', storageFileId);
      if (failedError) return jsonResponse({ error: 'Unable to record verification failure.' }, 500, headers);
      return jsonResponse({ error: 'Uploaded object was not found.' }, 404, headers);
    }

    const actualSize = typeof head.ContentLength === 'number' ? head.ContentLength : null;
    const actualMime = typeof head.ContentType === 'string' ? head.ContentType : null;
    if (
      (expectedSize !== null && actualSize !== expectedSize)
      || (record.file_size !== null && actualSize !== record.file_size)
      || (expectedMime !== null && actualMime !== null && actualMime !== expectedMime)
      || (record.mime_type !== null && actualMime !== null && actualMime !== record.mime_type)
    ) {
      await service.from('storage_files').update({ upload_status: 'FAILED' }).eq('id', storageFileId);
      return jsonResponse({ error: 'Uploaded object metadata did not match.' }, 409, headers);
    }

    const { error: updateError } = await service
      .from('storage_files')
      .update({
        upload_status: 'VERIFIED',
        file_size: actualSize ?? record.file_size,
        mime_type: actualMime ?? record.mime_type,
      })
      .eq('id', storageFileId);
    if (updateError) {
      return jsonResponse({ error: 'Unable to record verified upload metadata.' }, 500, headers);
    }
    return jsonResponse({ verified: true, storage_file_id: storageFileId, object_key: objectKey }, 200, headers);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload verification failed.';
    if (message.includes('not configured') || message.includes('configuration')) {
      return jsonResponse({ error: message }, 503, headers);
    }
    if (message.includes('session') || message.includes('profile')) {
      return jsonResponse({ error: 'Authentication or authorization failed.' }, 401, headers);
    }
    return jsonResponse({ error: 'Unable to verify upload.' }, 500, headers);
  }
});
