import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudMeshTransitionError, transitionCloudMeshTask } from './task-state-machine';
import type { CloudMeshTask } from './types';

const task: CloudMeshTask = {
  id: 'task-001',
  userId: 'user-001',
  goal: 'Create a portfolio site',
  status: 'planned',
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

test('requires approval before queueing and records approval time', () => {
  const awaiting = transitionCloudMeshTask(task, 'awaiting_approval', '2026-12-10T00:01:00.000Z');
  assert.throws(
    () => transitionCloudMeshTask(awaiting, 'approved', '2026-12-10T00:02:00.000Z'),
    /Explicit user approval/,
  );
  const approved = transitionCloudMeshTask(
    awaiting,
    'approved',
    '2026-12-10T00:02:00.000Z',
    { approvalGranted: true },
  );
  const queued = transitionCloudMeshTask(approved, 'queued', '2026-12-10T00:03:00.000Z');
  assert.equal(approved.approvedAt, '2026-12-10T00:02:00.000Z');
  assert.equal(queued.status, 'queued');
});

test('rejects approval bypass and illegal terminal transitions', () => {
  assert.throws(() => transitionCloudMeshTask(task, 'queued'), CloudMeshTransitionError);
  const cancelled = transitionCloudMeshTask(task, 'cancelled', '2026-12-10T00:01:00.000Z');
  assert.throws(() => transitionCloudMeshTask(cancelled, 'queued'), CloudMeshTransitionError);
});

test('rejects non-monotonic task timestamps', () => {
  assert.throws(
    () => transitionCloudMeshTask(task, 'awaiting_approval', '2026-12-09T23:59:00.000Z'),
    /timestamps must be monotonic/,
  );
});
