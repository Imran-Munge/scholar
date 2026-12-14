export const EDUCATIONAL_FILE_LIMIT = 15 * 1024 * 1024;

export const EDUCATIONAL_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export function validateEducationalFile(file: File): string | null {
  if (!file || file.size <= 0) return 'Select a non-empty file.';
  if (file.size > EDUCATIONAL_FILE_LIMIT) return 'File exceeds the 15 MB upload limit.';
  if (!EDUCATIONAL_MIME_TYPES.has(file.type)) {
    return 'Unsupported file type. Upload PDF, Word, PowerPoint, PNG, JPEG or WebP.';
  }
  if (!file.name.trim()) return 'A file name is required.';
  return null;
}
