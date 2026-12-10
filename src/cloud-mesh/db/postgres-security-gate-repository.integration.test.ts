import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { PostgresSecurityGateRepository } from './postgres-security-gate-repository';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;

test('PostgreSQL security gate records are owner-scoped and bind one exact workflow run', {
  skip: !connectionString,
}, async () => {
  const repository = new PostgresSecurityGateRepository(connectionString!);
  const userId = 'security-gate-ci-' + randomUUID();
  const idempotencyKey = randomUUID().replaceAll('-', '');
  const headSha = 'a'.repeat(40);
  const dispatchRef = 'ghost-security-gate-' + idempotencyKey;
  const created = await repository.createDispatch({
    userId, idempotencyKey, repository: 'Debrajdutta-Developer/Ghost-AI',
    workflowId: 54321, dispatchRef, headSha,
  });
  assert.equal(created.status, 'dispatching');
  assert.equal(created.headSha, headSha);
  const dispatchLeases = await Promise.all([
    repository.acquireDispatchLease(userId, created.id),
    repository.acquireDispatchLease(userId, created.id),
  ]);
  assert.equal(dispatchLeases.filter(Boolean).length, 1);
  const dispatchLease = dispatchLeases.find(Boolean)!;
  assert.equal(await repository.markDispatch(userId, created.id, dispatchLease, true), true);

  const correlated = await repository.bindRunFromWebhook({
    repository: created.repository, workflowId: created.workflowId,
    headSha, runId: 7654321,
  });
  assert.equal(correlated?.id, created.id);
  assert.equal(correlated?.status, 'requested');
  assert.equal(correlated?.dispatchRef, dispatchRef);

  const fetched = await repository.getRunForWebhook(7654321);
  assert.equal(fetched?.id, created.id);
  assert.equal(fetched?.headSha, headSha);

  assert.equal(await repository.recordVerification(7654321, true, 'success', 'verified'), true);
  assert.equal(await repository.recordVerification(7654321, false, 'failure', 'replay'), false);

  const replay = await repository.bindRunFromWebhook({
    repository: created.repository, workflowId: created.workflowId,
    headSha, runId: 7654322,
  });
  assert.equal(replay, null);

  const idempotent = await repository.createDispatch({
    userId, idempotencyKey, repository: created.repository,
    workflowId: created.workflowId, dispatchRef, headSha,
  });
  assert.equal(idempotent.id, created.id);
  assert.equal(idempotent.status, 'verified');
});
