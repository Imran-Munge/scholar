import { supabase } from '@/src/lib/supabase';
import { StorageConfigurationError } from './storage.errors';
import type {
  ContentType,
  EducationalFileCategory,
  EducationalUploadResult,
} from './storage.types';
import { getEducationalFileMimeType, validateEducationalFile } from './storage.validation';

async function invokeError(error: unknown, fallback: string): Promise<Error> {
  if (error && typeof error === 'object') {
    const details = error as { message?: unknown; name?: unknown; context?: unknown };
    if (details.context instanceof Response) {
      try {
        const payload = await details.context.clone().json() as { error?: unknown; message?: unknown };
        const serverMessage = payload.error ?? payload.message;
        if (typeof serverMessage === 'string' && serverMessage.trim()) return new Error(serverMessage);
      } catch {
        // Keep the SDK error when the response is not JSON.
      }
    }
    const message = typeof details.message === 'string' ? details.message : fallback;
    if (details.name === 'FunctionsFetchError') {
      return new Error(`${fallback} The upload service could not be reached. Check your connection and retry.`);
    }
    return new Error(message);
  }
  return new Error(fallback);
}

export async function uploadEducationalFile(
  category: EducationalFileCategory,
  file: File,
): Promise<EducationalUploadResult> {
  const validationError = validateEducationalFile(file);
  if (validationError) throw new Error(validationError);
  if (!supabase) throw new StorageConfigurationError('Supabase is not configured.');

  const form = new FormData();
  form.append('category', category);
  const mimeType = getEducationalFileMimeType(file);
  form.append('file', new Blob([file], { type: mimeType }), file.name);

  // Stream through the authenticated Edge Function. This avoids browser-to-Backblaze
  // CORS restrictions while keeping the Backblaze credentials server-side.
  const { data, error } = await supabase.functions.invoke('b2-upload-file', { body: form });
  if (error) throw await invokeError(error, 'Unable to upload the file.');
  const result = data as {
    verified?: boolean;
    provider?: 'backblaze';
    storage_file_id?: string;
    object_key?: string;
    file_name?: string;
    file_size?: number;
    mime_type?: string;
  };
  if (
    result?.verified !== true
    || result.provider !== 'backblaze'
    || !result.storage_file_id
    || !result.object_key
  ) {
    throw new Error('The storage service returned an incomplete upload confirmation.');
  }

  return {
    provider: 'backblaze',
    storage_file_id: result.storage_file_id,
    path: result.object_key,
    object_key: result.object_key,
    url: '',
    file_name: result.file_name || file.name,
    file_size: result.file_size ?? file.size,
    mime_type: result.mime_type || getEducationalFileMimeType(file),
  };
}

export async function getEducationalFileDownloadUrl(
  contentType: ContentType,
  contentId: string,
): Promise<{ url: string; file_name?: string }> {
  if (!supabase) throw new StorageConfigurationError('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke('b2-create-download-url', {
    body: { content_type: contentType, content_id: contentId },
  });
  if (error) throw await invokeError(error, 'Unable to authorize the download.');
  if (!data?.url) throw new Error('The download authorization response is invalid.');
  return data as { url: string; file_name?: string };
}

export async function getEducationalFilePreview(
  contentType: ContentType,
  contentId: string,
): Promise<Blob> {
  if (!supabase) throw new StorageConfigurationError('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke('b2-preview-file', {
    body: { content_type: contentType, content_id: contentId },
  });
  if (error) throw await invokeError(error, 'Unable to load the file preview.');
  if (!(data instanceof Blob)) {
    throw new Error('The preview service returned an invalid file response.');
  }
  return data;
}

export async function deleteEducationalFile(
  contentType: ContentType,
  contentId: string,
): Promise<void> {
  if (!supabase) throw new StorageConfigurationError('Supabase is not configured.');
  const { error } = await supabase.functions.invoke('b2-delete-file', {
    body: { content_type: contentType, content_id: contentId },
  });
  if (error) throw await invokeError(error, 'Unable to delete the file.');
}
