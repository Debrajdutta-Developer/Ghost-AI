import test from 'node:test';
import assert from 'node:assert/strict';
import { S3CompatibleMediaObjectStorage } from './s3-compatible-media-object-storage.ts';

const options = {
  endpoint: 'https://account.r2.cloudflarestorage.com',
  bucket: 'ghost-media',
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key-material-long-enough',
  now: () => new Date('2026-12-14T12:00:00.000Z'),
};

test('creates a short-lived signed upload URL and a unique owner-neutral object key', () => {
  const storage = new S3CompatibleMediaObjectStorage(options);
  const result = storage.createUploadUrl({
    jobId: '123e4567-e89b-12d3-a456-426614174000',
    mediaType: 'image', retention: 'temporary', mimeType: 'image/png',
  });
  assert.match(result.objectKey, /^media\/temporary\/image\/123e4567-e89b-12d3-a456-426614174000\/[0-9a-f-]+\.png$/);
  assert.match(result.url, /^https:\/\/account\.r2\.cloudflarestorage\.com\/ghost-media\//);
  assert.match(result.url, /X-Amz-Signature=[a-f0-9]{64}/);
  assert.equal(result.expiresInSeconds, 900);
});

test('signs downloads for the requested object and rejects traversal keys', () => {
  const storage = new S3CompatibleMediaObjectStorage(options);
  const url = storage.createDownloadUrl('media/library/image/job/output.webp');
  assert.match(url, /X-Amz-Expires=300/);
  assert.throws(() => storage.createDownloadUrl('media/../secrets'), /invalid_media_object_key/);
});

test('requires complete HTTPS storage configuration', () => {
  assert.throws(() => new S3CompatibleMediaObjectStorage({ ...options, endpoint: 'http://localhost:9000' }), /invalid_media_object_storage_configuration/);
});
