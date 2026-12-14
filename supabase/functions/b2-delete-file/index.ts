import {
  corsHeaders,
  createServiceClient,
  deleteObject,
  getAuthenticatedProfile,
  jsonResponse,
  originAllowed,
} from '../_shared/b2.ts';

type ContentType = 'note' | 'question_paper' | 'unit_paper' | 'resource';

const tables: Record<ContentType, {
  table: string;
  ownerColumn: string;
  bucket: string;
  collegeColumn: string;
  branchColumn: string;
}> = {
  note: { table: 'notes', ownerColumn: 'author_id', bucket: 'notes', collegeColumn: 'college_id', branchColumn: 'branch_id' },
  question_paper: { table: 'question_papers', ownerColumn: 'uploaded_by', bucket: 'question-papers', collegeColumn: 'college_id', branchColumn: 'branch_id' },
  unit_paper: { table: 'unit_papers', ownerColumn: 'uploaded_by', bucket: 'question-papers', collegeColumn: 'college_id', branchColumn: 'branch_id' },
  resource: { table: 'resources', ownerColumn: 'uploaded_by', bucket: 'resources', collegeColumn: 'college_id', branchColumn: 'branch_id' },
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
      .select(`id, ${table.ownerColumn}, file_path, file_provider, file_object_key, storage_file_id,
        ${table.collegeColumn}, ${table.branchColumn}`)
      .eq('id', contentId)
      .maybeSingle();
    if (contentError || !content) return jsonResponse({ error: 'File metadata not found.' }, 404, headers);

    const ownerId = content[table.ownerColumn] as string;
    const isOwner = ownerId === auth.profileId;
    const role = auth.access?.role as string | undefined;
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
    const permissions = Array.isArray(auth.access?.permissions) ? auth.access.permissions as string[] : [];
    const isModerator = permissions.includes('admin.content.moderate')
      || (role === 'AMBASSADOR' && permissions.includes('ambassador.content.moderate'));

    let inScope = false;
    if (role === 'AMBASSADOR') {
      const scopes = Array.isArray(auth.access?.scopes) ? auth.access.scopes as Array<{ college_id: string; branch_id: string | null }> : [];
      inScope = scopes.some((scope) =>
        scope.college_id === content[table.collegeColumn]
        && (scope.branch_id === null || scope.branch_id === content[table.branchColumn])
      );
    }
    if (!isOwner && !isAdmin && !(isModerator && inScope)) {
      return jsonResponse({ error: 'You cannot delete this file.' }, 403, headers);
    }
    if (role === 'AMBASSADOR') {
      return jsonResponse({ error: 'Ambassadors cannot permanently delete content.' }, 403, headers);
    }

    if (content.file_provider === 'backblaze') {
      let objectKey = content.file_object_key as string | null;
      if (content.storage_file_id) {
        const { data: storage } = await service
          .from('storage_files')
          .select('object_key')
          .eq('id', content.storage_file_id)
          .maybeSingle();
        objectKey = storage?.object_key || objectKey;
      }
      if (!objectKey) return jsonResponse({ error: 'Backblaze object key was not found.' }, 404, headers);
      await deleteObject(objectKey);
      if (content.storage_file_id) {
        await service.from('storage_files').update({
          upload_status: 'DELETED',
          deleted_at: new Date().toISOString(),
        }).eq('id', content.storage_file_id);
      }
    } else if (typeof content.file_path === 'string' && content.file_path) {
      await service.storage.from(table.bucket).remove([content.file_path]);
    }

    const { error: deleteError } = await service.from(table.table).delete().eq('id', contentId);
    if (deleteError) return jsonResponse({ error: 'The object was deleted but content metadata could not be removed.' }, 500, headers);
    await service.from('audit_events').insert({
      actor_profile_id: auth.profileId,
      target_profile_id: ownerId,
      action: 'storage.file.deleted',
      target_type: contentType,
      target_id: contentId,
      reason: 'Authorized file deletion',
      metadata: {
        provider: content.file_provider,
        storage_file_id: content.storage_file_id,
      },
    });
    return jsonResponse({ deleted: true, content_type: contentType, content_id: contentId }, 200, headers);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'File deletion failed.';
    if (message.includes('not configured') || message.includes('configuration')) {
      return jsonResponse({ error: message }, 503, headers);
    }
    if (message.includes('session') || message.includes('profile')) {
      return jsonResponse({ error: 'Authentication or authorization failed.' }, 401, headers);
    }
    return jsonResponse({ error: 'Unable to delete file.' }, 500, headers);
  }
});
