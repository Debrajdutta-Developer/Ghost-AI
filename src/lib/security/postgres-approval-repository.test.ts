import test from 'node:test';
import assert from 'node:assert/strict';
import { PostgresApprovalRepository } from './postgres-approval-repository.ts';
import { hashApprovalAuditEvent } from './human-approval.ts';
import type { ApprovalAuditEvent, ApprovalRequest } from './human-approval.ts';

function fixture() {
  const request: ApprovalRequest = {
    id: '11111111-1111-4111-8111-111111111111',
    version: 1,
    tenantId: 'tenant-a',
    requesterSubject: 'requester-1',
    action: 'review:candidate',
    justification: 'Independent review',
    payloadHash: 'a'.repeat(64),
    createdAt: '2026-11-30T12:00:00.000Z',
    expiresAt: '2026-11-30T12:15:00.000Z',
    status: 'pending',
    policyVersion: 'approval-policy-v1',
  };
  const event: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'> = {
    id: '22222222-2222-4222-8222-222222222222',
    occurredAt: request.createdAt,
    requestId: request.id,
    tenantId: request.tenantId,
    actorSubject: request.requesterSubject,
    eventType: 'requested',
    requestVersion: 1,
    payloadHash: request.payloadHash,
  };
  return { request, event };
}

function mockPool(options: { currentVersion?: number; updatedRowCount?: number; failAuditInsert?: boolean } = {}) {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const client = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (options.failAuditInsert && sql.includes('INSERT INTO ghost_approval_audit_events')) throw new Error('simulated_audit_insert_failure');
      if (sql.includes('SELECT version FROM ghost_approval_requests')) {
        return { rows: options.currentVersion === undefined ? [{ version: 1 }] : [{ version: options.currentVersion }], rowCount: 1 };
      }
      if (sql.includes('UPDATE ghost_approval_requests')) {
        return { rows: [], rowCount: options.updatedRowCount ?? 1 };
      }
      if (sql.includes('SELECT event_hash FROM ghost_approval_audit_events')) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async connect() { return client; },
    async query() { return { rows: [], rowCount: 0 }; },
    async end() {},
  };
  return { pool, calls };
}

test('create stores request and audit event in one transaction', async () => {
  const { request, event } = fixture();
  const { pool, calls } = mockPool();
  const repository = new PostgresApprovalRepository(pool as never);
  await repository.create(request, event);
  assert.equal(calls[0].sql, 'BEGIN');
  assert.ok(calls.some((call) => call.sql.includes('INSERT INTO ghost_approval_requests')));
  assert.ok(calls.some((call) => call.sql.includes('INSERT INTO ghost_approval_audit_events')));
  assert.equal(calls.at(-1)?.sql, 'COMMIT');
});


test('rejects a mismatched audit event before opening a transaction', async () => {
  const { request, event } = fixture();
  const { pool, calls } = mockPool();
  const repository = new PostgresApprovalRepository(pool as never);
  await assert.rejects(repository.create(request, { ...event, tenantId: 'tenant-b' }), /approval_audit_event_mismatch/);
  assert.equal(calls.length, 0);
});

test('create rolls back the request if its audit insert fails', async () => {
  const { request, event } = fixture();
  const { pool, calls } = mockPool({ failAuditInsert: true });
  const repository = new PostgresApprovalRepository(pool as never);
  await assert.rejects(repository.create(request, event), /simulated_audit_insert_failure/);
  assert.equal(calls.at(-1)?.sql, 'ROLLBACK');
  assert.equal(calls.some((call) => call.sql === 'COMMIT'), false);
});

test('transition rolls back state update if audit append fails', async () => {
  const { request, event } = fixture();
  const next = { ...request, version: 2, status: 'approved' as const, reviewerSubject: 'reviewer-1', decidedAt: '2026-11-30T12:01:00.000Z' };
  const transitionEvent = { ...event, id: '33333333-3333-4333-8333-333333333333', actorSubject: 'reviewer-1', eventType: 'approved' as const, requestVersion: 2, occurredAt: next.decidedAt };
  const { pool, calls } = mockPool({ failAuditInsert: true });
  const repository = new PostgresApprovalRepository(pool as never);
  await assert.rejects(repository.transition(request.id, 1, next, transitionEvent), /simulated_audit_insert_failure/);
  assert.ok(calls.some((call) => call.sql.includes('UPDATE ghost_approval_requests')));
  assert.equal(calls.at(-1)?.sql, 'ROLLBACK');
  assert.equal(calls.some((call) => call.sql === 'COMMIT'), false);
});

test('transition compares locked version and atomically appends audit', async () => {
  const { request, event } = fixture();
  const next = { ...request, version: 2, status: 'approved' as const, reviewerSubject: 'reviewer-1', decidedAt: '2026-11-30T12:01:00.000Z' };
  const transitionEvent = { ...event, id: '33333333-3333-4333-8333-333333333333', actorSubject: 'reviewer-1', eventType: 'approved' as const, requestVersion: 2, occurredAt: next.decidedAt };
  const { pool, calls } = mockPool();
  const repository = new PostgresApprovalRepository(pool as never);
  const changed = await repository.transition(request.id, 1, next, transitionEvent);
  assert.equal(changed, true);
  assert.ok(calls.some((call) => call.sql.includes('FOR UPDATE')));
  assert.ok(calls.some((call) => call.sql.includes('UPDATE ghost_approval_requests')));
  assert.ok(calls.some((call) => call.sql.includes('INSERT INTO ghost_approval_audit_events')));
  assert.equal(calls.at(-1)?.sql, 'COMMIT');
});

test('stale version causes rollback without audit append', async () => {
  const { request, event } = fixture();
  const next = { ...request, version: 2, status: 'approved' as const, reviewerSubject: 'reviewer-1', decidedAt: '2026-11-30T12:01:00.000Z' };
  const transitionEvent = { ...event, id: '33333333-3333-4333-8333-333333333333', actorSubject: 'reviewer-1', eventType: 'approved' as const, requestVersion: 2, occurredAt: next.decidedAt };
  const { pool, calls } = mockPool({ currentVersion: 3 });
  const repository = new PostgresApprovalRepository(pool as never);
  const changed = await repository.transition(request.id, 1, next, transitionEvent);
  assert.equal(changed, false);
  assert.equal(calls.at(-1)?.sql, 'ROLLBACK');
  assert.equal(calls.some((call) => call.sql.includes('INSERT INTO ghost_approval_audit_events')), false);
});

test('verifies the persisted PostgreSQL audit chain and detects tampering', async () => {
  const row = {
    event_id: '22222222-2222-4222-8222-222222222222',
    occurred_at: new Date('2026-11-30T12:00:00.000Z'),
    request_id: '11111111-1111-4111-8111-111111111111',
    tenant_id: 'tenant-a',
    actor_subject: 'requester-1',
    event_type: 'requested' as const,
    request_version: 1,
    payload_hash: 'a'.repeat(64),
    previous_hash: 'GENESIS',
    event_hash: '',
  };
  row.event_hash = hashApprovalAuditEvent({
    id: row.event_id,
    occurredAt: row.occurred_at.toISOString(),
    requestId: row.request_id,
    tenantId: row.tenant_id,
    actorSubject: row.actor_subject,
    eventType: row.event_type,
    requestVersion: row.request_version,
    payloadHash: row.payload_hash,
    previousHash: row.previous_hash,
  });
  const pool = {
    async query() { return { rows: [{ ...row }], rowCount: 1 }; },
    async connect() { throw new Error('not_used'); },
    async end() {},
  };
  const repository = new PostgresApprovalRepository(pool as never);
  assert.equal(await repository.verifyAuditChain(), true);
  row.actor_subject = 'modified';
  assert.equal(await repository.verifyAuditChain(), false);
});
