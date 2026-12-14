export interface AttachmentInput {
  name?: unknown;
  mimeType?: unknown;
  size?: unknown;
  data?: unknown;
}

export interface ValidatedAttachment {
  name: string;
  mimeType: string;
  size: number;
  data: string;
}

export type AttachmentValidationResult =
  | { ok: true; attachment: ValidatedAttachment; bytes: number }
  | { ok: false; error: string };

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 16 * 1024 * 1024;

function startsWith(bytes: Buffer, signature: number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

function matchesMime(bytes: Buffer, mime: string): boolean {
  switch (mime) {
    case 'image/png': return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/jpeg': return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case 'image/gif': return bytes.subarray(0, 6).toString('ascii').match(/^GIF8[79]a$/) !== null;
    case 'image/webp': return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    case 'application/pdf': return bytes.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'video/mp4':
    case 'video/quicktime': return bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp';
    case 'video/webm':
    case 'audio/webm': return startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
    case 'audio/wav':
    case 'audio/x-wav': return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE';
    case 'audio/mpeg': return startsWith(bytes, [0x49, 0x44, 0x33]) || (bytes.length > 1 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    case 'text/plain':
    case 'text/csv':
    case 'text/markdown':
    case 'application/json': {
      let text: string;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch { return false; }
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return false;
      if (mime === 'application/json') {
        try { JSON.parse(text); } catch { return false; }
      }
      return true;
    }
    default: return false;
  }
}

export function validateAttachment(input: AttachmentInput, currentTotalBytes = 0): AttachmentValidationResult {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const mimeType = typeof input.mimeType === 'string' ? input.mimeType.trim().toLowerCase() : '';
  const data = typeof input.data === 'string' ? input.data : '';
  const declaredSize = typeof input.size === 'number' && Number.isSafeInteger(input.size) ? input.size : 0;

  if (!name || name.length > 160 || /[\\/\u0000-\u001f]/.test(name)) {
    return { ok: false, error: 'Attachment filename is invalid.' };
  }
  if (!data || data.length > Math.ceil(MAX_FILE_BYTES / 3) * 4) {
    return { ok: false, error: 'Attachment data is missing or exceeds the 8 MB limit.' };
  }
  if (data.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) {
    return { ok: false, error: 'Attachment data is not valid Base64.' };
  }

  const bytes = Buffer.from(data, 'base64');
  if (bytes.length === 0 || bytes.toString('base64') !== data) {
    return { ok: false, error: 'Attachment data is not canonical Base64.' };
  }
  if (bytes.length > MAX_FILE_BYTES || declaredSize !== bytes.length) {
    return { ok: false, error: 'Attachment size does not match its data or exceeds 8 MB.' };
  }
  if (currentTotalBytes + bytes.length > MAX_TOTAL_BYTES) {
    return { ok: false, error: 'Combined attachment size must not exceed 16 MB.' };
  }
  if (!matchesMime(bytes, mimeType)) {
    return { ok: false, error: 'Attachment content does not match an allowed file type.' };
  }

  return {
    ok: true,
    attachment: { name, mimeType, size: bytes.length, data },
    bytes: bytes.length,
  };
}
