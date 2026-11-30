import { Pool, type PoolClient } from 'pg';
import {
  hashApprovalAuditEvent,
  type ApprovalAuditEvent,
  type ApprovalRepository,
  type ApprovalRequest,
} from './human-approval.ts';

type ApprovalEventInput = Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'>;

function timestampFromRow(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw new Error('invalid_approval_timestamp');
  return date.toISOString();
}

function requestFromRow(row: Record<string, unknown>): ApprovalRequest {
  return {
    id: String(row.id),
    version: Number(row.version),
    tenantId: String(row.tenant_id),
    requesterSubject: String(row.requester_subject),
    action: String(row.action),
    justification: String(row.justification),
    payloadHash: String(row.payload_hash),
    createdAt: timestampFromRow(row.created_at),
    expiresAt: timestampFromRow(row.expires_at),
    status: row.status as ApprovalRequest['status'],
    policyVersion: String(row.policy_version),
    ...(row.reviewer_subject ? { reviewerSubject: String(row.reviewer_subject) } : {}),
    ...(row.decided_at ? { decidedAt: timestampFromRow(row.decided_at) } : {}),
    ...(row.decision_reason ? { decisionReason: String(row.decision_reason) } : {}),
    ...(row.consumed_at ? { consumedAt: timestampFromRow(row.consumed_at) } : {}),
  };
}

function assertEventMatchesRequest(
  request: ApprovalRequest,
  event: ApprovalEventInput,
  expectedType: ApprovalAuditEvent['eventType'],
): void {
  if (
    event.requestId !== request.id ||
    event.tenantId !== request.tenantId ||
    event.requestVersion !== request.version ||
    event.payloadHash !== request.payloadHash ||
    event.eventType !== expectedType
  ) throw new Error('approval_audit_event_mismatch');
}

async function appendAuditEvent(client: PoolClient, event: ApprovalEventInput): Promise<void> {
  // Serialize all appends so the global chain has one unambiguous predecessor.
  await client.query('SELECT pg_advisory_xact_lock(1195853907, 1)');
  const previous = await client.query<{ event_hash: string }>(
    'SELECT event_hash FROM ghost_approval_audit_events ORDER BY sequence_id DESC LIMIT 1',
  );
  const previousHash = previous.rows[0]?.event_hash ?? 'GENESIS';
  const eventHash = hashApprovalAuditEvent({ ...event, previousHash });
  await client.query(
    `INSERT INTO ghost_approval_audit_events
      (event_id, occurred_at, request_id, tenant_id, actor_subject, event_type,
       request_version, payload_hash, previous_hash, event_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      event.id, event.occurredAt, event.requestId, event.tenantId, event.actorSubject,
      event.eventType, event.requestVersion, event.payloadHash, previousHash, eventHash,
    ],
  );
}

export class PostgresApprovalRepository implements ApprovalRepository {
  constructor(private readonly pool: Pool) {}

  async create(request: ApprovalRequest, event: ApprovalEventInput): Promise<void> {
    assertEventMatchesRequest(request, event, 'requested');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO ghost_approval_requests
          (id, version, tenant_id, requester_subject, action, justification,
           payload_hash, created_at, expires_at, status, policy_version,
           reviewer_subject, decided_at, decision_reason, consumed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          request.id, request.version, request.tenantId, request.requesterSubject,
          request.action, request.justification, request.payloadHash, request.createdAt,
          request.expiresAt, request.status, request.policyVersion,
          request.reviewerSubject ?? null, request.decidedAt ?? null,
          request.decisionReason ?? null, request.consumedAt ?? null,
        ],
      );
      await appendAuditEvent(client, event);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async get(id: string): Promise<ApprovalRequest | undefined> {
    const result = await this.pool.query(
      'SELECT * FROM ghost_approval_requests WHERE id = $1',
      [id],
    );
    return result.rows[0] ? requestFromRow(result.rows[0]) : undefined;
  }

  async transition(
    id: string,
    expectedVersion: number,
    next: ApprovalRequest,
    event: ApprovalEventInput,
  ): Promise<boolean> {
    const expectedEventType: ApprovalAuditEvent['eventType'] =
      next.status === 'approved' || next.status === 'rejected' || next.status === 'expired' ||
      next.status === 'revoked' || next.status === 'consumed'
        ? next.status
        : 'requested';
    assertEventMatchesRequest(next, event, expectedEventType);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const locked = await client.query(
        'SELECT version FROM ghost_approval_requests WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!locked.rows[0] || Number(locked.rows[0].version) !== expectedVersion) {
        await client.query('ROLLBACK');
        return false;
      }
      const updated = await client.query(
        `UPDATE ghost_approval_requests SET
          version=$2, status=$3, reviewer_subject=$4, decided_at=$5,
          decision_reason=$6, consumed_at=$7
         WHERE id=$1 AND version=$8`,
        [
          id, next.version, next.status, next.reviewerSubject ?? null,
          next.decidedAt ?? null, next.decisionReason ?? null,
          next.consumedAt ?? null, expectedVersion,
        ],
      );
      if (updated.rowCount !== 1) {
        await client.query('ROLLBACK');
        return false;
      }
      await appendAuditEvent(client, event);
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async verifyAuditChain(): Promise<boolean> {
    const result = await this.pool.query<{
      event_id: string;
      occurred_at: Date | string;
      request_id: string;
      tenant_id: string;
      actor_subject: string;
      event_type: ApprovalAuditEvent['eventType'];
      request_version: number;
      payload_hash: string;
      previous_hash: string;
      event_hash: string;
    }>(
      `SELECT event_id, occurred_at, request_id, tenant_id, actor_subject,
              event_type, request_version, payload_hash, previous_hash, event_hash
       FROM ghost_approval_audit_events ORDER BY sequence_id ASC`,
    );
    let previousHash = 'GENESIS';
    for (const row of result.rows) {
      if (row.previous_hash !== previousHash) return false;
      const expected = hashApprovalAuditEvent({
        id: row.event_id,
        occurredAt: new Date(row.occurred_at).toISOString(),
        requestId: row.request_id,
        tenantId: row.tenant_id,
        actorSubject: row.actor_subject,
        eventType: row.event_type,
        requestVersion: Number(row.request_version),
        payloadHash: row.payload_hash,
        previousHash,
      });
      if (expected !== row.event_hash) return false;
      previousHash = row.event_hash;
    }
    return true;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Creates a TLS-verifying PostgreSQL pool. The migration in
 * docs/migrations/001_human_approval.sql must be applied separately.
 */
export function createPostgresApprovalRepository(connectionString: string): PostgresApprovalRepository {
  if (!connectionString?.trim()) throw new Error('approval_database_url_required');
  const url = new URL(connectionString);
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('approval_database_url_must_be_postgresql');
  }
  return new PostgresApprovalRepository(new Pool({
    connectionString,
    ssl: { rejectUnauthorized: true },
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30_000,
    allowExitOnIdle: false,
    application_name: 'ghost-ai-approval',
  }));
}
