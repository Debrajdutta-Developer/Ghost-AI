import assert from 'node:assert/strict';
import test from 'node:test';
import { validateAttachment } from './attachment-validation.ts';

const encode = (value: Buffer | string) => Buffer.from(value).toString('base64');

test('accepts valid PNG and PDF signatures with exact byte lengths', () => {
  const png = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00]);
  const result = validateAttachment({ name: 'image.png', mimeType: 'image/png', size: png.length, data: encode(png) });
  assert.equal(result.ok, true);
  const pdf = Buffer.from('%PDF-1.7 test');
  assert.equal(validateAttachment({ name: 'doc.pdf', mimeType: 'application/pdf', size: pdf.length, data: encode(pdf) }).ok, true);
});

test('rejects mismatched MIME signatures, forged sizes and malformed Base64', () => {
  const text = Buffer.from('hello');
  assert.equal(validateAttachment({ name: 'fake.png', mimeType: 'image/png', size: 5, data: encode(text) }).ok, false);
  assert.equal(validateAttachment({ name: 'note.txt', mimeType: 'text/plain', size: 999, data: encode(text) }).ok, false);
  assert.equal(validateAttachment({ name: 'note.txt', mimeType: 'text/plain', size: 5, data: '%%%=' }).ok, false);
});

test('rejects unsupported types, unsafe names and oversized combined payloads', () => {
  const text = Buffer.from('hello');
  assert.equal(validateAttachment({ name: '../note.txt', mimeType: 'text/plain', size: 5, data: encode(text) }).ok, false);
  assert.equal(validateAttachment({ name: 'blob.bin', mimeType: 'application/octet-stream', size: 5, data: encode(text) }).ok, false);
  assert.equal(validateAttachment({ name: 'note.txt', mimeType: 'text/plain', size: 5, data: encode(text) }, 16 * 1024 * 1024 - 2).ok, false);
});

test('validates JSON syntax and UTF-8 text', () => {
  const json = Buffer.from('{"safe":true}');
  assert.equal(validateAttachment({ name: 'data.json', mimeType: 'application/json', size: json.length, data: encode(json) }).ok, true);
  const invalid = Buffer.from([0xff, 0xfe, 0xfd]);
  assert.equal(validateAttachment({ name: 'bad.txt', mimeType: 'text/plain', size: invalid.length, data: encode(invalid) }).ok, false);
});
