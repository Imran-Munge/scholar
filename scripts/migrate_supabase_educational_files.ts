import { createClient } from '@supabase/supabase-js';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const execute = process.argv.includes('--execute');
const batchArg = process.argv.find((arg) => arg.startsWith('--batch='));
const batchSize = Math.max(1, Math.min(100, Number(batchArg?.split('=')[1] ?? 10)));

const required = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const supabaseUrl = required('SUPABASE_URL');
const serviceRoleKey = required('SUPABASE_SERVICE_ROLE_KEY');
const keyId = required('B2_KEY_ID');
const applicationKey = required('B2_APPLICATION_KEY');
const bucketName = required('B2_BUCKET_NAME');
const endpoint = required('B2_ENDPOINT');
const region = required('B2_REGION');

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const s3 = new S3Client({
  region,
  endpoint,
  forcePathStyle: true,
  credentials: { accessKeyId: keyId, secretAccessKey: applicationKey },
});

const specs = [
  { table: 'notes', idColumn: 'id', ownerColumn: 'author_id', bucket: 'notes', category: 'notes' },
  { table: 'question_papers', idColumn: 'id', ownerColumn: 'uploaded_by', bucket: 'question-papers', category: 'question-papers' },
  { table: 'unit_papers', idColumn: 'id', ownerColumn: 'uploaded_by', bucket: 'question-papers', category: 'unit-papers' },
  { table: 'resources', idColumn: 'id', ownerColumn: 'uploaded_by', bucket: 'resources', category: 'resources' },
] as const;

for (const spec of specs) {
  const { data: rows, error } = await supabase
    .from(spec.table)
    .select(`${spec.idColumn}, ${spec.ownerColumn}, file_path, file_name, file_size, file_provider`)
    .is('file_provider', 'supabase')
    .not('file_path', 'is', null)
    .limit(batchSize);
  if (error) throw new Error(`Unable to inspect ${spec.table}: ${error.message}`);

  console.log(`[${execute ? 'EXECUTE' : 'DRY-RUN'}] ${spec.table}: ${rows?.length ?? 0} eligible file(s)`);
  for (const row of rows ?? []) {
    const rowRecord = row as Record<string, unknown>;
    const ownerId = rowRecord[spec.ownerColumn] as string;
    const originalName = typeof row.file_name === 'string' && row.file_name
      ? row.file_name
      : `${spec.table}-${row.id}`;
    const safeName = originalName.normalize('NFKC').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
    const objectKey = `${spec.category}/${ownerId}/${row.id}/${safeName}`;

    const { data: existing } = await supabase
      .from('storage_files')
      .select('id')
      .eq('provider', 'backblaze')
      .eq('object_key', objectKey)
      .maybeSingle();
    if (existing) {
      console.log(`SKIP duplicate ${spec.table}/${row.id}`);
      continue;
    }
    if (!execute) {
      console.log(`WOULD MIGRATE ${spec.table}/${row.id} -> ${objectKey}`);
      continue;
    }

    const { data: downloaded, error: downloadError } = await supabase.storage
      .from(spec.bucket)
      .download(row.file_path);
    if (downloadError || !downloaded) {
      console.log(`FAIL ${spec.table}/${row.id}: unable to read Supabase object`);
      continue;
    }
    const body = new Uint8Array(await downloaded.arrayBuffer());
    if (typeof row.file_size === 'number' && row.file_size !== body.byteLength) {
      console.log(`FAIL ${spec.table}/${row.id}: metadata size mismatch`);
      continue;
    }

    try {
      await s3.send(new PutObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Body: body,
        ContentType: downloaded.type || 'application/octet-stream',
      }));
      const head = await s3.send(new HeadObjectCommand({ Bucket: bucketName, Key: objectKey }));
      if (head.ContentLength !== body.byteLength) {
        throw new Error('B2 size verification failed');
      }

      const { data: storageFile, error: storageError } = await supabase
        .from('storage_files')
        .insert({
          provider: 'backblaze',
          bucket_name: bucketName,
          object_key: objectKey,
          original_filename: originalName,
          mime_type: downloaded.type || 'application/octet-stream',
          file_size: body.byteLength,
          uploaded_by: ownerId,
          related_content_type: spec.table === 'notes' ? 'note'
            : spec.table === 'question_papers' ? 'question_paper'
            : spec.table === 'unit_papers' ? 'unit_paper'
            : 'resource',
          related_content_id: row.id,
          category: spec.category,
          upload_status: 'VERIFIED',
          moderation_status: 'approved',
        })
        .select('id')
        .single();
      if (storageError || !storageFile) throw new Error(storageError?.message || 'metadata insertion failed');

      const { error: updateError } = await supabase
        .from(spec.table)
        .update({
          file_provider: 'backblaze',
          file_object_key: objectKey,
          storage_file_id: storageFile.id,
        })
        .eq(spec.idColumn, row.id);
      if (updateError) throw new Error(updateError.message);
      console.log(`MIGRATED ${spec.table}/${row.id}`);
    } catch (error) {
      console.log(`FAIL ${spec.table}/${row.id}: ${error instanceof Error ? error.message : 'unknown failure'}`);
    }
  }
}
