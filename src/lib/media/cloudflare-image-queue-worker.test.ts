import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudflareImageQueueWorker } from './cloudflare-image-queue-worker.ts';

function fixture(uploadOk = true) {
  const calls: string[] = [];
  const repository = {
    claimNext: async (input: unknown) => { calls.push('claim'); assert.deepEqual(input, {
      workerId: 'cloudflare-image-1', mediaTypes: ['image'], modelIds: ['cloudflare.flux-1-schnell'], maxConcurrentJobs: 1,
    }); return { id: '123e4567-e89b-12d3-a456-426614174000', prompt: 'a mountain lake', retention: 'library' }; },
    start: async () => { calls.push('start'); return true; },
    complete: async (_id: string, _worker: string, output: unknown) => { calls.push('complete'); assert.deepEqual(output, {
      objectKey: 'media/library/image/123e4567-e89b-12d3-a456-426614174000/output.jpg',
      mimeType: 'image/jpeg', sizeBytes: 4,
    }); return true; },
    fail: async () => { calls.push('fail'); return 'queued' as const; },
  };
  const generator = { generate: async () => { calls.push('generate'); return Buffer.from([0xff,0xd8,0xff,0xd9]); } };
  const storage = { createUploadUrl: () => {
    calls.push('sign');
    return { objectKey: 'media/library/image/123e4567-e89b-12d3-a456-426614174000/output.jpg', url: 'https://storage.example.test/signed', expiresInSeconds: 900 };
  }, createDownloadUrl: () => '' };
  const fetcher = async () => { calls.push('upload'); return { ok: uploadOk }; };
  const worker = new CloudflareImageQueueWorker({
    workerId: 'cloudflare-image-1', modelId: 'cloudflare.flux-1-schnell',
    repository: repository as never, generator, storage, fetcher: fetcher as unknown as typeof fetch,
  });
  return { worker, calls };
}

test('Cloudflare image worker claims, generates, uploads and completes Library outputs', async () => {
  const { worker, calls } = fixture();
  assert.equal(await worker.runOnce(), true);
  assert.deepEqual(calls, ['claim','start','generate','sign','upload','complete']);
});

test('Cloudflare image worker retries when object storage upload fails', async () => {
  const { worker, calls } = fixture(false);
  assert.equal(await worker.runOnce(), true);
  assert.equal(calls.at(-1), 'fail');
});

test('Cloudflare image worker idles when no job is queued', async () => {
  const repository = { claimNext: async () => null };
  const worker = new CloudflareImageQueueWorker({
    workerId: 'cloudflare-image-1', modelId: 'cloudflare.flux-1-schnell',
    repository: repository as never,
    generator: { generate: async () => Buffer.alloc(0) },
    storage: { createUploadUrl: () => { throw new Error('not_expected'); }, createDownloadUrl: () => '' },
  });
  assert.equal(await worker.runOnce(), false);
});
