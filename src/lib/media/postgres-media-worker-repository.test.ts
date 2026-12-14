import test from 'node:test';
import assert from 'node:assert/strict';
import { PostgresMediaWorkerRepository } from './postgres-media-worker-repository.ts';

function fakePool(rows: unknown[] = []) {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  return {
    calls,
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      return { rows };
    },
  };
}

test('claims only through the privileged database function with worker capabilities', async () => {
  const pool = fakePool([]);
  const repository = new PostgresMediaWorkerRepository(pool as never);
  const result = await repository.claimNext({
    workerId: 'gpu-worker-a', mediaTypes: ['image'], modelIds: ['flux.1-schnell'],
  });
  assert.equal(result, null);
  assert.match(pool.calls[0].sql, /ghost_media_requeue_expired_leases/);
  assert.match(pool.calls[1].sql, /ghost_media_claim_next/);
  assert.deepEqual(pool.calls[1].values, ['gpu-worker-a', ['image'], ['flux.1-schnell'], 180, 1]);
});

test('rejects a worker with empty capabilities before database access', async () => {
  const pool = fakePool();
  const repository = new PostgresMediaWorkerRepository(pool as never);
  await assert.rejects(
    repository.claimNext({ workerId: 'worker', mediaTypes: [], modelIds: ['model'] }),
    /invalid_media_worker_capability/,
  );
  assert.equal(pool.calls.length, 0);
});

test('uses database functions for heartbeat and completion acknowledgements', async () => {
  const pool = fakePool([{ result: true }]);
  const repository = new PostgresMediaWorkerRepository(pool as never);
  assert.equal(await repository.heartbeat('job-1', 'worker-a'), true);
  assert.equal(await repository.complete('job-1', 'worker-a', {
    objectKey: 'media/user/job/output.png', mimeType: 'image/png', sizeBytes: 2048,
  }), true);
  assert.match(pool.calls[0].sql, /ghost_media_heartbeat/);
  assert.match(pool.calls[1].sql, /ghost_media_complete_job/);
});

test('returns bounded retry outcome and expired-lease recovery count', async () => {
  const pool = fakePool([{ result: 'queued' }]);
  const repository = new PostgresMediaWorkerRepository(pool as never);
  assert.equal(await repository.fail('job-1', 'worker-a', 'provider_timeout', true), 'queued');
  pool.calls.length = 0;
  (pool as { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }> }).query =
    async (sql, values) => {
      pool.calls.push({ sql, values });
      return { rows: [{ result: '3' }] };
    };
  assert.equal(await repository.requeueExpiredLeases(), 3);
  assert.match(pool.calls[0].sql, /ghost_media_requeue_expired_leases/);
});
