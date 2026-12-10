import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCloudMeshBackupSnapshot } from './postgres-backup-repository';

const owner = 'owner-1';
const base = {
  schemaVersion: 2,
  product: 'Ghost AI Personal Cloud-Mesh',
  ownerUserId: owner,
  exportedAt: '2026-12-10T00:00:00.000Z',
  datasets: {
    tasks: [{
      id: '11111111-1111-4111-8111-111111111111',
      userId: owner, goal: 'Prepare a cloud-mesh plan.', status: 'planned',
      providerId: 'github', capabilityId: 'github.repository.read',
      approvedAt: null, sourceCommitSha: null, failureCode: null,
      createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
    }],
    taskEvents: [{
      id: '22222222-2222-4222-8222-222222222222',
      taskId: '11111111-1111-4111-8111-111111111111',
      actorUserId: owner, eventType: 'task_created', fromStatus: null, toStatus: 'planned',
      createdAt: '2026-12-10T00:00:00.000Z',
    }],
    securityGateRuns: [],
    executionAuditEvents: [],
  },
};

test('validates owner-bound backup snapshot and returns dataset counts', () => {
  assert.deepEqual(validateCloudMeshBackupSnapshot(base, owner), {
    valid: true, schemaVersion: 2,
    counts: { tasks: 1, taskEvents: 1, securityGateRuns: 0, executionAuditEvents: 0 },
  });
});

test('rejects snapshots belonging to another owner or unsupported schema', () => {
  assert.throws(() => validateCloudMeshBackupSnapshot(base, 'different-owner'), /backup_snapshot_header_invalid/);
  assert.throws(() => validateCloudMeshBackupSnapshot({ ...base, schemaVersion: 99 }, owner), /backup_snapshot_header_invalid/);
});

test('rejects task events that reference a task outside the snapshot', () => {
  const invalid = structuredClone(base);
  invalid.datasets.taskEvents[0].taskId = '33333333-3333-4333-8333-333333333333';
  assert.throws(() => validateCloudMeshBackupSnapshot(invalid, owner), /backup_snapshot_task_event_invalid/);
});

test('rejects unknown fields and malformed task status', () => {
  const extra = structuredClone(base) as typeof base & { accessToken?: string };
  extra.accessToken = 'must-not-be-restored';
  assert.throws(() => validateCloudMeshBackupSnapshot(extra, owner), /backup_snapshot_header_invalid/);
  const invalid = structuredClone(base);
  invalid.datasets.tasks[0].status = 'admin';
  assert.throws(() => validateCloudMeshBackupSnapshot(invalid, owner), /backup_snapshot_task_invalid/);
});
