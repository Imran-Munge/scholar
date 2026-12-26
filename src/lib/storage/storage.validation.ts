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

const MIME_BY_EXTENSION: Record<string, string> = {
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

export function getEducationalFileMimeType(file: File): string {
  const supplied = file.type?.trim().toLowerCase();
  if (supplied && EDUCATIONAL_MIME_TYPES.has(supplied)) return supplied;
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  return MIME_BY_EXTENSION[extension] || supplied || 'application/octet-stream';
}

export function validateEducationalFile(file: File): string | null {
  if (!file || file.size <= 0) return 'Select a non-empty file.';
  if (file.size > EDUCATIONAL_FILE_LIMIT) return 'File exceeds the 15 MB upload limit.';
  if (!EDUCATIONAL_MIME_TYPES.has(getEducationalFileMimeType(file))) {
    return 'Unsupported file type. Upload PDF, Word, PowerPoint, PNG, JPEG or WebP.';
  }
  if (!file.name.trim()) return 'A file name is required.';
  return null;
}
