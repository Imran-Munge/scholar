import {
  createS3Client,
  createServiceClient,
  corsHeaders,
  getAuthenticatedProfile,
  jsonResponse,
  originAllowed,
} from '../_shared/b2.ts';
import { GetObjectCommand } from 'npm:@aws-sdk/client-s3@3';

type ContentType = 'note' | 'question_paper' | 'unit_paper' | 'resource';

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

const mimeTypes: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function fileMimeType(filename: string): string {
  const extension = filename.split('.').pop()?.toLowerCase() || '';
  return mimeTypes[extension] || 'application/octet-stream';
}

function safeInlineFilename(filename: string): string {
  return filename.normalize('NFKD').replace(/[^\x20-\x7E]/g, '_').replace(/[\\/\r\n"]/g, '_').slice(0, 160) || 'preview-file';
}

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
      .select(`id, ${table.ownerColumn}, file_path, file_name, file_provider, file_object_key, storage_file_id, ${table.approvedColumns.join(', ')}`)
      .eq('id', contentId)
      .maybeSingle();

    if (contentError || !content) {
      return jsonResponse({ error: 'File metadata not found.' }, 404, headers);
    }

    const isOwner = content[table.ownerColumn] === auth.profileId;
    const approved = table.approvedColumns.every((column) =>
      column === 'is_hidden' ? content[column] !== true : content[column] === true
    );
    if (!isOwner && !approved) {
      return jsonResponse({ error: 'This file is not available for preview.' }, 403, headers);
    }

    const filename = safeInlineFilename(content.file_name || 'preview-file');
    const responseHeaders: Record<string, string> = {
      ...headers,
      'Content-Type': fileMimeType(filename),
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    };

    if (content.file_provider === 'backblaze') {
      let storageFile: { object_key: string; upload_status: string } | null = null;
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

      const { client, config } = createS3Client();
      const object = await client.send(new GetObjectCommand({
        Bucket: config.bucketName,
        Key: objectKey,
      }));
      if (!object.Body) {
        return jsonResponse({ error: 'The stored file is empty.' }, 404, headers);
      }
      if (object.ContentLength !== undefined) {
        responseHeaders['Content-Length'] = String(object.ContentLength);
      }
      return new Response(object.Body.transformToWebStream(), {
        status: 200,
        headers: responseHeaders,
      });
    }

    if (typeof content.file_path !== 'string' || !content.file_path) {
      return jsonResponse({ error: 'Stored file path was not found.' }, 404, headers);
    }
    const { data: file, error: fileError } = await service.storage
      .from(table.bucket)
      .download(content.file_path);
    if (fileError || !file) {
      return jsonResponse({ error: 'The stored file could not be loaded.' }, 404, headers);
    }
    return new Response(file.stream(), {
      status: 200,
      headers: {
        ...responseHeaders,
        'Content-Length': String(file.size),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'File preview failed.';
    if (message.includes('not configured') || message.includes('configuration')) {
      return jsonResponse({ error: message }, 503, headers);
    }
    if (message.includes('session') || message.includes('profile')) {
      return jsonResponse({ error: 'Authentication or authorization failed.' }, 401, headers);
    }
    return jsonResponse({ error: 'Unable to load this file preview.' }, 500, headers);
  }
});
