import { createHash } from 'node:crypto';

export const MAX_LIBRARY_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_LIBRARY_FILES = 100;
export const MAX_LIBRARY_TOTAL_BYTES = 50 * 1024 * 1024;

export interface ValidatedLibraryUpload {
  filename: string;
  mimeType: string;
  bytes: Buffer;
  sha256: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function hasValidSignature(mimeType: string, bytes: Buffer): boolean {
  if (mimeType === 'application/pdf') return bytes.subarray(0, 5).toString('ascii') === '%PDF-';
  if (mimeType === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === 'image/webp') return bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  if (mimeType.startsWith('text/') || mimeType === 'application/json') {
    const text = bytes.toString('utf8');
    return !text.includes('\uFFFD') && !text.includes('\0');
  }
  return false;
}

export function validateLibraryUpload(input: unknown): { ok: true; upload: ValidatedLibraryUpload } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'invalid_upload' };
  const value = input as Record<string, unknown>;
  if (typeof value.filename !== 'string' || value.filename.trim().length < 1 || value.filename.length > 180 ||
      /[\\/\\u0000-\\u001f\\u007f]/.test(value.filename)) return { ok: false, error: 'invalid_filename' };
  if (typeof value.mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(value.mimeType)) return { ok: false, error: 'unsupported_file_type' };
  if (typeof value.dataBase64 !== 'string' || value.dataBase64.length < 4 || value.dataBase64.length > Math.ceil(MAX_LIBRARY_FILE_BYTES * 4 / 3) + 8 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.dataBase64)) return { ok: false, error: 'invalid_file_data' };

  const bytes = Buffer.from(value.dataBase64, 'base64');
  if (bytes.length < 1 || bytes.length > MAX_LIBRARY_FILE_BYTES || bytes.toString('base64') !== value.dataBase64) return { ok: false, error: 'file_size_out_of_range' };
  if (!hasValidSignature(value.mimeType, bytes)) return { ok: false, error: 'file_signature_mismatch' };

  return {
    ok: true,
    upload: {
      filename: value.filename.trim(),
      mimeType: value.mimeType,
      bytes,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    },
  };
}
