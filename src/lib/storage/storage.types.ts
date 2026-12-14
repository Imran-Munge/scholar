export type EducationalFileCategory =
  | 'notes'
  | 'question-papers'
  | 'unit-papers'
  | 'resources';

export type ContentType =
  | 'note'
  | 'question_paper'
  | 'unit_paper'
  | 'resource';

export type StorageProvider = 'supabase' | 'backblaze';

export interface UploadAuthorization {
  storage_file_id: string;
  object_key: string;
  upload_url: string;
  expires_in: number;
  bucket_name: string;
  provider: 'backblaze';
}

export interface EducationalUploadResult {
  provider: 'backblaze';
  storage_file_id: string;
  path: string;
  object_key: string;
  url: string;
  file_name: string;
  file_size: number;
  mime_type: string;
}
