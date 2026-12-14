import test from 'node:test';
import assert from 'node:assert/strict';
import { PostgresMediaJobRepository } from './postgres-media-job-repository.ts';
import type { Pool, PoolClient } from 'pg';

function makePool(handler: (sql: string, values?: unknown[]) => unknown) {
  const queries: string[] = [];
  const client = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push(sql);
      return handler(sql, values);
    },
    release: () => undefined,
  };
  const pool = { connect: async () => client } as unknown as Pool;
  return { pool, queries, client: client as unknown as PoolClient };
}

const row = {
  id: '00000000-0000-4000-8000-000000000001',
  owner_id: 'user-1',
  media_type: 'image',
  prompt: 'A mountain landscape',
  model_id: 'flux.1-schnell',
  status: 'queued',
  retention: 'temporary',
  idempotency_key: 'request-key-00000001',
  request_options: {},
  attempt: 0,
  max_attempts: 2,
  worker_id: null,
  lease_expires_at: null,
  output_object_key: null,
  output_mime_type: null,
  error_code: null,
  created_at: new Date('2026-12-14T00:00:00.000Z'),
  updated_at: new Date('2026-12-14T00:00:00.000Z'),
  expires_at: null,
};

const request = {
  mediaType: 'image' as const,
  prompt: 'A mountain landscape',
  modelId: 'flux.1-schnell',
  idempotencyKey: 'request-key-00000001',
  retention: 'temporary' as const,
};

test('submits an owner-scoped media job and returns the inserted record', async () => {
  const { pool, queries } = makePool((sql) => {
    if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
    if (sql.includes("set_config('app.ghost_user_id'")) return { rows: [], rowCount: 1 };
    if (sql.includes('INSERT INTO public.ghost_media_jobs')) return { rows: [row], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const result = await new PostgresMediaJobRepository(pool).submit('user-1', request);
  assert.equal(result.created, true);
  assert.equal(result.job.userId, 'user-1');
  assert.equal(result.job.status, 'queued');
  assert.ok(queries.some((sql) => sql.includes("set_config('app.ghost_user_id'")));
});

test('returns an existing identical idempotent job without creating a duplicate', async () => {
  const { pool } = makePool((sql) => {
    if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
    if (sql.includes("set_config('app.ghost_user_id'")) return { rows: [], rowCount: 1 };
    if (sql.includes('INSERT INTO public.ghost_media_jobs')) return { rows: [], rowCount: 0 };
    if (sql.includes('SELECT') && sql.includes('idempotency_key')) return { rows: [{ ...row, options_match: true }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const result = await new PostgresMediaJobRepository(pool).submit('user-1', request);
  assert.equal(result.created, false);
  assert.equal(result.job.id, row.id);
});

test('rejects reuse of an idempotency key with a different payload', async () => {
  const { pool } = makePool((sql) => {
    if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
    if (sql.includes("set_config('app.ghost_user_id'")) return { rows: [], rowCount: 1 };
    if (sql.includes('INSERT INTO public.ghost_media_jobs')) return { rows: [], rowCount: 0 };
    if (sql.includes('SELECT') && sql.includes('idempotency_key')) return { rows: [row], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  await assert.rejects(
    () => new PostgresMediaJobRepository(pool).submit('user-1', { ...request, prompt: 'Different prompt' }),
    /idempotency_key_conflict/,
  );
});

test('cancels only jobs that are still queued', async () => {
  const { pool } = makePool((sql) => {
    if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
    if (sql.includes("set_config('app.ghost_user_id'")) return { rows: [], rowCount: 1 };
    if (sql.includes("SET status = 'cancelled'")) return { rows: [], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  assert.equal(await new PostgresMediaJobRepository(pool).cancelQueued('user-1', row.id), true);
});

test('cancels queued, claimed or running jobs and revokes the active lease', async () => {
  const pool = {
    connect: async () => ({
      query: async (sql: string) => {
        if (sql.startsWith('UPDATE public.ghost_media_jobs')) {
          assert.match(sql, /worker_id = NULL/);
          assert.match(sql, /lease_expires_at = NULL/);
          assert.match(sql, /'queued','claimed','running'/);
          return { rowCount: 1, rows: [] };
        }
        return { rowCount: null, rows: [] };
      },
      release: () => undefined,
    }),
  };
  const repository = new PostgresMediaJobRepository(pool as never);
  assert.equal(await repository.cancel('owner-1', 'job-1'), true);
});

test('enforces a bounded active-job queue without a daily generation quota', async () => {
  const { pool } = makePool((sql) => {
    if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
    if (sql.includes("set_config('app.ghost_user_id'")) return { rows: [], rowCount: 1 };
    if (sql.includes('INSERT INTO public.ghost_media_jobs')) return { rows: [row], rowCount: 1 };
    if (sql.includes('active_count')) return { rows: [{ active_count: 6 }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  await assert.rejects(
    () => new PostgresMediaJobRepository(pool).submit('user-1', request),
    /media_user_queue_limit/,
  );
});
