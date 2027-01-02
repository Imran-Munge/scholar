import {
  corsHeaders,
  createGetUrl,
  createServiceClient,
  getAuthenticatedProfile,
  jsonResponse,
  originAllowed,
} from '../_shared/b2.ts';

type ContentType = 'note' | 'question_paper' | 'unit_paper' | 'resource';

function previewMimeType(filename: string | null): string | undefined {
  const extension = filename?.split('.').pop()?.toLowerCase();
  const types: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };
  return extension ? types[extension] : undefined;
}

const tables: Record<ContentType, {
  table: string;
  ownerColumn: string;
  bucket: string;
  approvedColumns: string[];
}> = {
  note: { table: 'notes', ownerColumn: 'author_id', bucket: 'notes', approvedColumns: ['is_verified', 'is_hidden'] },
  question_paper: { table: 'question_papers', ownerColumn: 'uploaded_by', bucket: 'question-papers', approvedColumns: ['is_verified', 'is_hidden'] },
  unit_paper: { table: 'unit_papers', ownerColumn: 'uploaded_by', bucket: 'question-papers', approvedColumns: ['is_verified', 'is_hidden'] },
  resource: { table: 'resources', ownerColumn: 'uploaded_by', bucket: 'resources', approvedColumns: ['is_approved', 'is_hidden'] },
};

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const headers = corsHeaders(origin);
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405, headers);
  if (!origin || !originAllowed(origin)) return jsonResponse({ error: 'Origin not allowed.' }, 403, headers);

  try {
    const auth = await getAuthenticatedProfile(request);
    const body = await request.json();
    const contentType = body.content_type as ContentType;
    const contentId = typeof body.content_id === 'string' ? body.content_id : '';
    if (!contentId || !tables[contentType]) {
      return jsonResponse({ error: 'Invalid content reference.' }, 400, headers);
    }
    const table = tables[contentType];
    const service = createServiceClient(auth.supabaseUrl, auth.serviceRoleKey);
    const { data: content, error: contentError } = await service
      .from(table.table)
      .select(`id, ${table.ownerColumn}, file_path, file_name, file_provider, file_object_key, storage_file_id,
        ${table.approvedColumns.join(', ')}`)
      .eq('id', contentId)
      .maybeSingle();
    if (contentError || !content) {
      return jsonResponse({ error: 'File metadata not found.' }, 404, headers);
    }
    const ownerId = content[table.ownerColumn] as string;
    const isOwner = ownerId === auth.profileId;
    const approved = table.approvedColumns.every((column) =>
      column === 'is_hidden' ? content[column] !== true : content[column] === true
    );
    if (!isOwner && !approved) {
      return jsonResponse({ error: 'This file is not available for download.' }, 403, headers);
    }

    if (content.file_provider === 'backblaze') {
      let storageFile: any = null;
      if (content.storage_file_id) {
        const { data } = await service
          .from('storage_files')
          .select('object_key, upload_status')
          .eq('id', content.storage_file_id)
          .maybeSingle();
        storageFile = data;
      }
      const objectKey = storageFile?.object_key || content.file_object_key;
      if (!objectKey || storageFile?.upload_status !== 'VERIFIED') {
        return jsonResponse({ error: 'Verified file metadata was not found.' }, 404, headers);
      }
      const url = await createGetUrl(objectKey, 300, previewMimeType(content.file_name));
      return jsonResponse({
        url,
        file_name: content.file_name || 'download',
        expires_in: 300,
        provider: 'backblaze',
      }, 200, headers);
    }

    if (typeof content.file_path !== 'string' || !content.file_path) {
      return jsonResponse({ error: 'Legacy file path was not found.' }, 404, headers);
    }
    const { data: signed, error: signedError } = await service.storage
      .from(table.bucket)
      .createSignedUrl(content.file_path, 300);
    if (!signedError && signed?.signedUrl) {
      return jsonResponse({
        url: signed.signedUrl,
        file_name: content.file_name || 'download',
        expires_in: 300,
        provider: 'supabase',
      }, 200, headers);
    }
    const publicUrl = service.storage.from(table.bucket).getPublicUrl(content.file_path).data.publicUrl;
    return jsonResponse({
      url: publicUrl,
      file_name: content.file_name || 'download',
      expires_in: null,
      provider: 'supabase',
    }, 200, headers);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Download authorization failed.';
    if (message.includes('not configured') || message.includes('configuration')) {
      return jsonResponse({ error: message }, 503, headers);
    }
    if (message.includes('session') || message.includes('profile')) {
      return jsonResponse({ error: 'Authentication or authorization failed.' }, 401, headers);
    }
    return jsonResponse({ error: 'Unable to authorize download.' }, 500, headers);
  }
});
