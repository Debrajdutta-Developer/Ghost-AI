import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PostgresCloudMeshTaskRepository } from './postgres-task-repository';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;

test('PostgreSQL task repository enforces owner isolation and explicit approval transitions', {
  skip: !connectionString,
}, async () => {
  const repository = new PostgresCloudMeshTaskRepository(connectionString!);
  const userId = `cloud-mesh-task-ci-${randomUUID()}`;
  const created = await repository.createTask({
    userId,
    goal: 'Prepare a reviewed Cloud-Mesh project plan.',
    providerId: 'github',
    capabilityId: 'github.repository.create-branch',
  });

  assert.equal(created.status, 'planned');
  assert.equal(created.userId, userId);

  const hiddenFromOtherUser = await repository.getTask(`other-${randomUUID()}`, created.id);
  assert.equal(hiddenFromOtherUser, null);

  const awaitingApproval = await repository.transitionTask({
    userId,
    taskId: created.id,
    nextStatus: 'awaiting_approval',
  });
  assert.equal(awaitingApproval.status, 'awaiting_approval');

  await assert.rejects(
    () => repository.transitionTask({
      userId,
      taskId: created.id,
      nextStatus: 'approved',
    }),
    /Explicit user approval is required/,
  );

  const approved = await repository.transitionTask({
    userId,
    taskId: created.id,
    nextStatus: 'approved',
    approvalGranted: true,
    metadata: { approvalSource: 'explicit-user-action' },
  });
  assert.equal(approved.status, 'approved');
  assert.ok(approved.approvedAt);

  const queued = await repository.transitionTask({
    userId,
    taskId: created.id,
    nextStatus: 'queued',
  });
  assert.equal(queued.status, 'queued');
  assert.equal(queued.approvedAt, approved.approvedAt);
});
