import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { PostgresProviderExecutionAudit } from './postgres-provider-execution-audit';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;

test('PostgreSQL execution audit persists minimal owner-scoped events', { skip: !connectionString }, async () => {
  const audit = new PostgresProviderExecutionAudit(connectionString!);
  const userId = `cloud-mesh-audit-${randomUUID()}`;
  const event = {
    userId,
    providerId: 'cloudflare' as const,
    capabilityId: 'cloudflare.pages.projects.list',
    idempotencyKey: `audit-${randomUUID()}`,
    phase: 'started' as const,
  };
  await audit.record(event);
  await audit.record({ ...event, phase: 'succeeded' });

  const otherUser = new Client({ connectionString: connectionString! });
  await otherUser.connect();
  try {
    await otherUser.query('BEGIN');
    await otherUser.query("SELECT set_config('cloud_mesh.user_id', $1, true)", [`other-${randomUUID()}`]);
    const hidden = await otherUser.query(
      'SELECT user_id FROM cloud_mesh.execution_audit_events WHERE user_id = $1', [userId]);
    assert.equal(hidden.rows.length, 0);
    await otherUser.query('ROLLBACK');
  } finally {
    await otherUser.end();
  }

  await assert.rejects(() => audit.record({ ...event, phase: 'failed' }));
  await audit.record({ ...event, phase: 'failed', outcomeCode: 'provider_unavailable' });
});

test('execution audit rejects payload-like and invalid event fields', { skip: !connectionString }, async () => {
  const audit = new PostgresProviderExecutionAudit(connectionString!);
  await assert.rejects(() => audit.record({
    userId: '', providerId: 'neon', capabilityId: 'neon.projects.list',
    idempotencyKey: 'key', phase: 'started',
  }));
});
