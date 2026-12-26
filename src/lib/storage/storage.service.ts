import { supabase } from '@/src/lib/supabase';
import { StorageAuthorizationError, StorageConfigurationError } from './storage.errors';
import type {
  ContentType,
  EducationalFileCategory,
  EducationalUploadResult,
  UploadAuthorization,
} from './storage.types';
import { getEducationalFileMimeType, validateEducationalFile } from './storage.validation';

async function invokeError(error: unknown, fallback: string): Promise<Error> {
  if (error && typeof error === 'object') {
    const details = error as { message?: unknown; name?: unknown; context?: unknown };
    const message = typeof details.message === 'string' ? details.message : fallback;
    if (details.context instanceof Response) {
      try {
        const payload = await details.context.clone().json() as { error?: unknown; message?: unknown };
        const serverMessage = payload.error ?? payload.message;
        if (typeof serverMessage === 'string' && serverMessage.trim()) {
          return new Error(serverMessage);
        }
      } catch {
        // Keep the SDK message if the response body is not JSON.
      }
    }
    if (details.name === 'FunctionsFetchError') {
      return new Error(
        `${fallback} The storage service could not be reached. Check the deployed Edge Function, allowed site origin, and network connection, then retry.`,
      );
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
  const mimeType = getEducationalFileMimeType(file);
  if (!supabase) throw new StorageConfigurationError('Supabase is not configured.');

  const { data: authorization, error: authorizationError } = await supabase.functions.invoke(
    'b2-create-upload-url',
    {
      body: {
        category,
        file_name: file.name,
        mime_type: mimeType,
        file_size: file.size,
      },
    },
  );
  if (authorizationError) throw await invokeError(authorizationError, 'Unable to authorize the upload.');
  const auth = authorization as UploadAuthorization;
  if (
    !auth?.upload_url
    || !auth.object_key
    || !auth.storage_file_id
    || auth.provider !== 'backblaze'
  ) {
    throw new Error('The upload authorization response is invalid.');
  }

  const uploadResponse = await fetch(auth.upload_url, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
    },
    body: file,
  });
  if (!uploadResponse.ok) {
    throw new Error(`The file upload failed (HTTP ${uploadResponse.status}).`);
  }

  const { data: verified, error: verifyError } = await supabase.functions.invoke(
    'b2-verify-upload',
    {
      body: {
        storage_file_id: auth.storage_file_id,
        object_key: auth.object_key,
        expected_size: file.size,
        expected_mime_type: mimeType,
      },
    },
  );
  if (verifyError) throw await invokeError(verifyError, 'Unable to verify the uploaded file.');
  if (!verified || (verified as { verified?: boolean }).verified !== true) {
    throw new Error('Backblaze could not verify the uploaded object.');
  }

  return {
    provider: 'backblaze',
    storage_file_id: auth.storage_file_id,
    path: auth.object_key,
    object_key: auth.object_key,
    url: '',
    file_name: file.name,
    file_size: file.size,
    mime_type: mimeType,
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
