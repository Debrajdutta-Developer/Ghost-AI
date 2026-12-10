import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryIdempotencyLedger } from './idempotency-ledger';
import type { IdempotencyClaim } from './types';

const claim: IdempotencyClaim = {
  userId: 'user-001',
  providerId: 'github',
  capabilityId: 'github.repository.create-branch',
  key: 'task-001-create-branch',
  requestHash: 'sha256:abc123',
};

test('claims once and reports duplicate in-progress requests', async () => {
  const ledger = new InMemoryIdempotencyLedger();
  assert.equal((await ledger.claim(claim)).outcome, 'claimed');
  assert.equal((await ledger.claim(claim)).outcome, 'in_progress');
});

test('rejects reusing an idempotency key with a different request hash', async () => {
  const ledger = new InMemoryIdempotencyLedger();
  await ledger.claim(claim);
  assert.equal((await ledger.claim({ ...claim, requestHash: 'sha256:other' })).outcome, 'conflict');
});

test('returns the stored completed result on duplicate claim', async () => {
  const ledger = new InMemoryIdempotencyLedger();
  await ledger.claim(claim);
  await ledger.complete(claim, { branch: 'ai/task-001' });
  const replay = await ledger.claim(claim);
  assert.equal(replay.outcome, 'completed');
  if (replay.outcome === 'completed') assert.deepEqual(replay.record.result, { branch: 'ai/task-001' });
});
