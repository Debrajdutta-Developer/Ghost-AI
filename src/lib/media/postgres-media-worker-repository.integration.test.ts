import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { PostgresMediaWorkerRepository } from './postgres-media-worker-repository.ts';

const adminUrl = process.env.GHOST_MEDIA_ADMIN_DATABASE_URL;
const workerUrl = process.env.GHOST_MEDIA_WORKER_TEST_DATABASE_URL;

test('PostgreSQL media worker dispatcher enforces leases, retries and concurrent claims', {
  skip: !adminUrl || !workerUrl,
}, async () => {
  const admin = new Pool({ connectionString: adminUrl, max: 2 });
  const workerPool = new Pool({ connectionString: workerUrl, max: 4 });
  const worker = new PostgresMediaWorkerRepository(workerPool);
  const ownerId = `media-worker-integration-${randomUUID()}`;
  const createdIds: string[] = [];

  async function createJob(retention: 'temporary' | 'library' = 'temporary') {
    const idempotencyKey = `worker-test:${randomUUID()}`;
    const result = await admin.query<{ id: string }>(
      `INSERT INTO public.ghost_media_jobs
        (owner_id, media_type, prompt, model_id, retention, idempotency_key)
       VALUES ($1,'image','integration test image','flux.1-schnell',$3,$2)
       RETURNING id`,
      [ownerId, idempotencyKey, retention],
    );
    const id = result.rows[0].id;
    createdIds.push(id);
    return id;
  }

  try {
    const concurrentJobId = await createJob();
    const claims = await Promise.all([
      worker.claimNext({ workerId: 'ci-worker-a', mediaTypes: ['image'], modelIds: ['flux.1-schnell'] }),
      worker.claimNext({ workerId: 'ci-worker-b', mediaTypes: ['image'], modelIds: ['flux.1-schnell'] }),
    ]);
    const claimed = claims.filter((job) => job !== null);
    assert.equal(claimed.length, 1, 'one queued job must be claimed exactly once');
    assert.equal(claimed[0]?.id, concurrentJobId);

    const workerId = claimed[0]!.workerId!;
    assert.equal(await worker.start(concurrentJobId, workerId), true);
    assert.equal(await worker.heartbeat(concurrentJobId, workerId), true);
    assert.equal(await worker.heartbeat(concurrentJobId, 'different-worker'), false);
    assert.equal(await worker.complete(concurrentJobId, workerId, {
      objectKey: `media/temporary/image/${concurrentJobId}/output.png`,
      mimeType: 'image/png',
      sizeBytes: 1024,
    }), true);

    const completed = await admin.query(
      'SELECT status, output_object_key, expires_at FROM public.ghost_media_jobs WHERE id = $1',
      [concurrentJobId],
    );
    assert.equal(completed.rows[0].status, 'succeeded');
    assert.ok(new Date(completed.rows[0].expires_at).getTime() > Date.now());

    const libraryJobId = await createJob('library');
    const libraryClaim = await worker.claimNext({
      workerId: 'ci-library-worker', mediaTypes: ['image'], modelIds: ['flux.1-schnell'],
    });
    assert.equal(libraryClaim?.id, libraryJobId);
    assert.equal(await worker.start(libraryJobId, 'ci-library-worker'), true);
    assert.equal(await worker.complete(libraryJobId, 'ci-library-worker', {
      objectKey: `media/library/image/${libraryJobId}/output.png`,
      mimeType: 'image/png', sizeBytes: 2048,
    }), true);
    const libraryItems = await admin.query(
      'SELECT owner_id, job_id, object_key FROM public.ghost_media_library_items WHERE job_id = $1',
      [libraryJobId],
    );
    assert.equal(libraryItems.rowCount, 1);
    assert.equal(libraryItems.rows[0].owner_id, ownerId);
    assert.equal(libraryItems.rows[0].object_key, `media/library/image/${libraryJobId}/output.png`);

    const retryJobId = await createJob();
    const firstAttempt = await worker.claimNext({
      workerId: 'ci-retry-worker', mediaTypes: ['image'], modelIds: ['flux.1-schnell'],
    });
    assert.equal(firstAttempt?.id, retryJobId);
    assert.equal(await worker.fail(retryJobId, 'ci-retry-worker', 'provider_timeout', true), 'queued');

    const secondAttempt = await worker.claimNext({
      workerId: 'ci-retry-worker', mediaTypes: ['image'], modelIds: ['flux.1-schnell'],
    });
    assert.equal(secondAttempt?.id, retryJobId);
    assert.equal(await worker.fail(retryJobId, 'ci-retry-worker', 'provider_timeout', true), 'failed');

    const expiredJobId = await createJob();
    const expiredClaim = await worker.claimNext({
      workerId: 'ci-expiry-worker', mediaTypes: ['image'], modelIds: ['flux.1-schnell'],
    });
    assert.equal(expiredClaim?.id, expiredJobId);
    await admin.query(
      "UPDATE public.ghost_media_jobs SET lease_expires_at = now() - interval '1 second' WHERE id = $1",
      [expiredJobId],
    );
    assert.equal(await worker.requeueExpiredLeases(), 1);

    const recovered = await worker.claimNext({
      workerId: 'ci-expiry-worker', mediaTypes: ['image'], modelIds: ['flux.1-schnell'],
    });
    assert.equal(recovered?.id, expiredJobId);
    await admin.query(
      "UPDATE public.ghost_media_jobs SET lease_expires_at = now() - interval '1 second' WHERE id = $1",
      [expiredJobId],
    );
    assert.equal(await worker.requeueExpiredLeases(), 1);
    const terminal = await admin.query(
      'SELECT status, error_code FROM public.ghost_media_jobs WHERE id = $1',
      [expiredJobId],
    );
    assert.equal(terminal.rows[0].status, 'failed');
    assert.equal(terminal.rows[0].error_code, 'worker_lease_expired');
  } finally {
    if (createdIds.length) {
      await admin.query('DELETE FROM public.ghost_media_jobs WHERE id = ANY($1::uuid[])', [createdIds]);
    }
    await Promise.all([workerPool.end(), admin.end()]);
  }
});
