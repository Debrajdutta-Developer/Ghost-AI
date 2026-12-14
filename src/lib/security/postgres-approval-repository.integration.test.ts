import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { PostgresApprovalRepository } from './postgres-approval-repository.ts';
import type { ApprovalAuditEvent, ApprovalRequest } from './human-approval.ts';

const connectionString = process.env.GHOST_APPROVAL_TEST_DATABASE_URL;

test('PostgreSQL approval repository integration', { skip: !connectionString }, async () => {
  const pool = new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 5000,
    application_name: 'ghost-ai-approval-integration-test',
  });
  const repository = new PostgresApprovalRepository(pool);

  try {
    const role = await pool.query<{
      current_user: string;
      can_update_audit: boolean;
      can_delete_audit: boolean;
      can_truncate_audit: boolean;
      can_delete_requests: boolean;
    }>(`
      SELECT current_user,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'UPDATE') AS can_update_audit,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'DELETE') AS can_delete_audit,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'TRUNCATE') AS can_truncate_audit,
        has_table_privilege(current_user, 'ghost_approval_requests', 'DELETE') AS can_delete_requests
    `);
    assert.equal(role.rows[0].current_user, 'ghost_approval_test');
    assert.equal(role.rows[0].can_update_audit, false);
    assert.equal(role.rows[0].can_delete_audit, false);
    assert.equal(role.rows[0].can_truncate_audit, false);
    assert.equal(role.rows[0].can_delete_requests, false);

    const requestId = randomUUID();
    const request: ApprovalRequest = {
      id: requestId,
      version: 1,
      tenantId: 'ci-tenant',
      requesterSubject: 'ci-requester',
      action: 'review:candidate',
      justification: 'PostgreSQL integration test',
      payloadHash: 'a'.repeat(64),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      status: 'pending',
      policyVersion: 'approval-policy-v1',
    };
    const requestedEvent: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'> = {
      id: randomUUID(),
      occurredAt: request.createdAt,
      requestId,
      tenantId: request.tenantId,
      actorSubject: request.requesterSubject,
      eventType: 'requested',
      requestVersion: 1,
      payloadHash: request.payloadHash,
    };

    await repository.create(request, requestedEvent);
    assert.deepEqual(await repository.get(requestId), request);

    const approved: ApprovalRequest = {
      ...request,
      version: 2,
      status: 'approved',
      reviewerSubject: 'ci-reviewer',
      decidedAt: new Date().toISOString(),
      decisionReason: 'Integration test approval',
    };
    const transitionEvent: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'> = {
      id: randomUUID(),
      occurredAt: approved.decidedAt as string,
      requestId,
      tenantId: request.tenantId,
      actorSubject: 'ci-reviewer',
      eventType: 'approved',
      requestVersion: 2,
      payloadHash: request.payloadHash,
    };

    const competingEvent: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'> = {
      ...transitionEvent,
      id: randomUUID(),
      actorSubject: 'ci-reviewer-2',
    };
    const outcomes = await Promise.all([
      repository.transition(requestId, 1, approved, transitionEvent),
      repository.transition(requestId, 1, approved, competingEvent),
    ]);
    assert.equal(outcomes.filter(Boolean).length, 1);
    assert.equal((await repository.get(requestId))?.version, 2);
    assert.equal((await repository.get(requestId))?.status, 'approved');
    assert.equal(await repository.verifyAuditChain(), true);
  } finally {
    await repository.close();
  }
});
