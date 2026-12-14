import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { PostgresMediaJobRepository } from './postgres-media-job-repository.ts';

const connectionString = process.env.GHOST_MEDIA_API_TEST_DATABASE_URL;

test('media API database role is owner-scoped and supports idempotent job lifecycle', {
  skip: !connectionString,
}, async () => {
  const pool = new Pool({ connectionString, max: 3 });
  const repository = new PostgresMediaJobRepository(pool);
  const owner = 'media-api-test-' + randomUUID();
  const otherOwner = 'media-api-other-' + randomUUID();
  const idempotencyKey = 'media-api:' + randomUUID();
  const request = {
    mediaType: 'image' as const,
    prompt: 'integration test image',
    modelId: 'cloudflare.flux-1-schnell',
    idempotencyKey,
    retention: 'temporary' as const,
    options: { width: 512, height: 512 },
  };

  try {
    const first = await repository.submit(owner, request);
    assert.equal(first.created, true);
    assert.equal(first.job.expiresAt, undefined, 'temporary retention begins after successful generation');
    const duplicate = await repository.submit(owner, request);
    assert.equal(duplicate.created, false);
    assert.equal(duplicate.job.id, first.job.id);
    assert.equal(await repository.get(otherOwner, first.job.id), null);
    assert.equal(await repository.cancel(owner, first.job.id), true);
    const cancelled = await repository.get(owner, first.job.id);
    assert.equal(cancelled?.status, 'cancelled');
    assert.deepEqual(await repository.listLibrary(owner), []);
  } finally {
    await pool.end();
  }
});
