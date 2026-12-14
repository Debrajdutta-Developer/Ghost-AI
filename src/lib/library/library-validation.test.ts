import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLibraryUpload } from './library-validation.ts';

test('accepts a bounded plain text library file', () => {
  const dataBase64 = Buffer.from('GHOST AI notes').toString('base64');
  const result = validateLibraryUpload({ filename: 'notes.txt', mimeType: 'text/plain', dataBase64 });
  assert.equal(result.ok, true);
});

test('rejects path traversal, unsupported formats, and MIME spoofing', () => {
  const dataBase64 = Buffer.from('not a PDF').toString('base64');
  assert.equal(validateLibraryUpload({ filename: '../secret.txt', mimeType: 'text/plain', dataBase64 }).ok, false);
  assert.equal(validateLibraryUpload({ filename: 'payload.exe', mimeType: 'application/x-msdownload', dataBase64 }).ok, false);
  assert.equal(validateLibraryUpload({ filename: 'fake.pdf', mimeType: 'application/pdf', dataBase64 }).ok, false);
});
