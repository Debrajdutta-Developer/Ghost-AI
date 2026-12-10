import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { PostgresIdempotencyLedger } from './postgres-idempotency-ledger';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;

test('PostgreSQL ledger claims atomically, replays results, rejects hash conflicts, and enforces RLS', {
  skip: !connectionString,
}, async () => {
  const ledger = new PostgresIdempotencyLedger(connectionString!);
  const userId = `cloud-mesh-ci-${randomUUID()}`;
  const claim = {
    userId,
    providerId: 'github' as const,
    capabilityId: 'github.repository.create-branch',
    key: `ci-${randomUUID()}`,
    requestHash: 'sha256:cloud-mesh-test-request',
  };

  const concurrent = await Promise.all([
    ledger.claim(claim),
    ledger.claim(claim),
  ]);
  assert.deepEqual(
    concurrent.map((item) => item.outcome).sort(),
    ['claimed', 'in_progress'],
  );

  const completed = await ledger.complete(claim, { branch: 'ai/cloud-mesh-ci' });
  assert.equal(completed.status, 'completed');
  assert.deepEqual(completed.result, { branch: 'ai/cloud-mesh-ci' });

  const replay = await ledger.claim(claim);
  assert.equal(replay.outcome, 'completed');
  if (replay.outcome === 'completed') {
    assert.deepEqual(replay.record.result, { branch: 'ai/cloud-mesh-ci' });
  }

  const conflict = await ledger.claim({
    ...claim,
    requestHash: 'sha256:different-request',
  });
  assert.equal(conflict.outcome, 'conflict');

  const failedClaim = { ...claim, key: `failed-${randomUUID()}` };
  assert.equal((await ledger.claim(failedClaim)).outcome, 'claimed');
  const failed = await ledger.fail(failedClaim, 'provider_unavailable');
  assert.equal(failed.status, 'failed');
  assert.equal(failed.failureCode, 'provider_unavailable');

  const otherUser = new Client({ connectionString });
  await otherUser.connect();
  try {
    await otherUser.query('BEGIN');
    await otherUser.query(
      "SELECT set_config('cloud_mesh.user_id', $1, true)",
      [`different-user-${randomUUID()}`],
    );
    const hidden = await otherUser.query(
      'SELECT user_id FROM cloud_mesh.idempotency_records WHERE user_id = $1',
      [userId],
    );
    assert.equal(hidden.rows.length, 0);
    await otherUser.query('ROLLBACK');
  } finally {
    await otherUser.end();
  }
});
