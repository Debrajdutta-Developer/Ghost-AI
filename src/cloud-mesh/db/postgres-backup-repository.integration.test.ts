import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PostgresCloudMeshBackupRepository, validateCloudMeshBackupSnapshot } from './postgres-backup-repository';
import { PostgresCloudMeshTaskRepository } from './postgres-task-repository';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;

test('backup exporter reads only the owner datasets and omits provider credentials', { skip: !connectionString }, async () => {
  const userId = `cloud-mesh-backup-${randomUUID()}`;
  const tasks = new PostgresCloudMeshTaskRepository(connectionString!);
  const created = await tasks.createTask({ userId, goal: 'Backup test task', providerId: 'github' });
  await tasks.transitionTask({ userId, taskId: created.id, nextStatus: 'awaiting_approval' });
  const exporter = new PostgresCloudMeshBackupRepository(connectionString!);
  const snapshot = await exporter.exportUserSnapshot(userId);
  const validated = validateCloudMeshBackupSnapshot(snapshot, userId);
  assert.equal(validated.valid, true);
  assert.equal(validated.counts.tasks, 1);
  assert.equal(validated.counts.taskEvents, 2);
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('encrypted_credentials'), false);
  assert.equal(serialized.includes('access_token'), false);
  assert.equal(serialized.includes('oauth_pending_states'), false);
});
