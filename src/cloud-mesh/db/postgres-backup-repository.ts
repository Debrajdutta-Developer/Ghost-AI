import { Client } from 'pg';

type QueryResultLike<Row> = { rows: Row[] };
interface PgClientLike {
  connect(): Promise<void>;
  query<Row = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<QueryResultLike<Row>>;
  end(): Promise<void>;
}
type PgClientFactory = (connectionString: string) => PgClientLike;

const LIMITS = {
  tasks: 1_000,
  taskEvents: 5_000,
  securityGateRuns: 1_000,
  executionAuditEvents: 5_000,
} as const;

function iso(value: Date | string | null): string | null {
  if (value === null) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('backup_invalid_database_timestamp');
  return date.toISOString();
}

function assertWithinLimit(name: string, rows: unknown[], limit: number): void {
  if (rows.length > limit) throw new Error('backup_dataset_limit_exceeded:' + name);
}

export interface CloudMeshBackupSnapshot {
  schemaVersion: 2;
  product: 'Ghost AI Personal Cloud-Mesh';
  ownerUserId: string;
  exportedAt: string;
  datasets: {
    tasks: Array<Record<string, unknown>>;
    taskEvents: Array<Record<string, unknown>>;
    securityGateRuns: Array<Record<string, unknown>>;
    executionAuditEvents: Array<Record<string, unknown>>;
  };
}

/**
 * Owner-scoped, read-only export. It deliberately excludes provider grants,
 * encrypted credentials, OAuth states, idempotency payload/results and secrets.
 */
export class PostgresCloudMeshBackupRepository {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: PgClientFactory = (connectionString) =>
      new Client({ connectionString, connectionTimeoutMillis: 5_000 }) as unknown as PgClientLike,
  ) {
    if (!connectionString.trim()) throw new Error('A database connection string is required.');
  }

  async exportUserSnapshot(userId: string, exportedAt = new Date().toISOString()): Promise<CloudMeshBackupSnapshot> {
    if (!userId.trim() || userId.length > 256) throw new Error('backup_invalid_owner');
    const timestamp = new Date(exportedAt);
    if (!Number.isFinite(timestamp.getTime())) throw new Error('backup_invalid_export_timestamp');

    const client = this.createClient(this.connectionString);
    let connected = false;
    let transactionStarted = false;
    try {
      await client.connect();
      connected = true;
      await client.query('BEGIN READ ONLY');
      transactionStarted = true;
      await client.query("SELECT set_config('cloud_mesh.user_id', $1, true)", [userId]);

      const [tasks, taskEvents, securityGateRuns, executionAuditEvents] = await Promise.all([
        client.query<{
          id: string; user_id: string; goal: string; status: string; provider_id: string | null;
          capability_id: string | null; approved_at: Date | string | null; source_commit_sha: string | null;
          failure_code: string | null; created_at: Date | string; updated_at: Date | string;
        }>(
          `SELECT id::text, user_id, goal, status, provider_id, capability_id, approved_at,
            source_commit_sha, failure_code, created_at, updated_at
           FROM cloud_mesh.tasks WHERE user_id = $1 ORDER BY created_at ASC LIMIT $2`,
          [userId, LIMITS.tasks + 1],
        ),
        client.query<{
          id: string; task_id: string; actor_user_id: string; event_type: string;
          from_status: string | null; to_status: string | null; created_at: Date | string;
        }>(
          `SELECT event.id::text, event.task_id::text, event.actor_user_id, event.event_type,
            event.from_status, event.to_status, event.created_at
           FROM cloud_mesh.task_events event
           JOIN cloud_mesh.tasks task ON task.id = event.task_id
           WHERE task.user_id = $1
           ORDER BY event.created_at ASC LIMIT $2`,
          [userId, LIMITS.taskEvents + 1],
        ),
        client.query<{
          id: string; repository: string; workflow_id: string | number; dispatch_ref: string;
          head_sha: string; run_id: string | number | null; status: string; conclusion: string | null;
          verification_reason: string | null; created_at: Date | string; updated_at: Date | string;
          verified_at: Date | string | null;
        }>(
          `SELECT id::text, repository, workflow_id, dispatch_ref, head_sha, run_id, status,
            conclusion, verification_reason, created_at, updated_at, verified_at
           FROM cloud_mesh.security_gate_runs WHERE user_id = $1
           ORDER BY created_at ASC LIMIT $2`,
          [userId, LIMITS.securityGateRuns + 1],
        ),
        client.query<{
          id: string; provider_id: string; capability_id: string; idempotency_key: string;
          phase: string; outcome_code: string | null; created_at: Date | string;
        }>(
          `SELECT id::text, provider_id, capability_id, idempotency_key, phase, outcome_code, created_at
           FROM cloud_mesh.execution_audit_events WHERE user_id = $1
           ORDER BY created_at ASC LIMIT $2`,
          [userId, LIMITS.executionAuditEvents + 1],
        ),
      ]);

      assertWithinLimit('tasks', tasks.rows, LIMITS.tasks);
      assertWithinLimit('taskEvents', taskEvents.rows, LIMITS.taskEvents);
      assertWithinLimit('securityGateRuns', securityGateRuns.rows, LIMITS.securityGateRuns);
      assertWithinLimit('executionAuditEvents', executionAuditEvents.rows, LIMITS.executionAuditEvents);

      const snapshot: CloudMeshBackupSnapshot = {
        schemaVersion: 2,
        product: 'Ghost AI Personal Cloud-Mesh',
        ownerUserId: userId,
        exportedAt: timestamp.toISOString(),
        datasets: {
          tasks: tasks.rows.map((row) => ({
            id: row.id, userId: row.user_id, goal: row.goal, status: row.status,
            providerId: row.provider_id, capabilityId: row.capability_id,
            approvedAt: iso(row.approved_at), sourceCommitSha: row.source_commit_sha,
            failureCode: row.failure_code, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
          })),
          taskEvents: taskEvents.rows.map((row) => ({
            id: row.id, taskId: row.task_id, actorUserId: row.actor_user_id,
            eventType: row.event_type, fromStatus: row.from_status, toStatus: row.to_status,
            createdAt: iso(row.created_at),
          })),
          securityGateRuns: securityGateRuns.rows.map((row) => ({
            id: row.id, repository: row.repository, workflowId: Number(row.workflow_id),
            dispatchRef: row.dispatch_ref, headSha: row.head_sha,
            runId: row.run_id === null ? null : Number(row.run_id), status: row.status,
            conclusion: row.conclusion, verificationReason: row.verification_reason,
            createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), verifiedAt: iso(row.verified_at),
          })),
          executionAuditEvents: executionAuditEvents.rows.map((row) => ({
            id: row.id, providerId: row.provider_id, capabilityId: row.capability_id,
            idempotencyKey: row.idempotency_key, phase: row.phase, outcomeCode: row.outcome_code,
            createdAt: iso(row.created_at),
          })),
        },
      };

      const serialized = JSON.stringify(snapshot);
      if (new TextEncoder().encode(serialized).byteLength > 950_000) {
        throw new Error('backup_snapshot_size_limit_exceeded');
      }
      await client.query('COMMIT');
      transactionStarted = false;
      return snapshot;
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      if (connected) await client.end();
    }
  }
}

const TASK_STATUSES = new Set([
  'planned', 'awaiting_approval', 'approved', 'queued', 'running', 'verifying',
  'succeeded', 'blocked', 'failed', 'rollback_required', 'rolled_back', 'cancelled',
]);
const PROVIDERS = new Set(['github', 'cloudflare', 'google-drive', 'neon']);
const GATE_STATUSES = new Set(['dispatching', 'dispatch_failed', 'dispatched', 'requested', 'verified', 'failed']);
const AUDIT_PHASES = new Set(['started', 'succeeded', 'failed']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[a-f0-9]{40}([a-f0-9]{24})?$/i;

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
function validDate(value: unknown): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}
function validText(value: unknown, max = 4096): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}
function exactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key)) && keys.every((key) => key in value);
}

/** Validates backup provenance, owner binding, schema, row shapes and references. Does not write to the database. */
export function validateCloudMeshBackupSnapshot(snapshot: unknown, expectedOwnerId: string): {
  valid: true;
  schemaVersion: 2;
  counts: { tasks: number; taskEvents: number; securityGateRuns: number; executionAuditEvents: number };
} {
  if (!record(snapshot) || !exactKeys(snapshot, ['schemaVersion', 'product', 'ownerUserId', 'exportedAt', 'datasets']) ||
      snapshot.schemaVersion !== 2 || snapshot.product !== 'Ghost AI Personal Cloud-Mesh' ||
      snapshot.ownerUserId !== expectedOwnerId || !validDate(snapshot.exportedAt) || !record(snapshot.datasets) ||
      !exactKeys(snapshot.datasets, ['tasks', 'taskEvents', 'securityGateRuns', 'executionAuditEvents'])) {
    throw new Error('backup_snapshot_header_invalid');
  }
  const { tasks, taskEvents, securityGateRuns, executionAuditEvents } = snapshot.datasets;
  if (!Array.isArray(tasks) || tasks.length > LIMITS.tasks ||
      !Array.isArray(taskEvents) || taskEvents.length > LIMITS.taskEvents ||
      !Array.isArray(securityGateRuns) || securityGateRuns.length > LIMITS.securityGateRuns ||
      !Array.isArray(executionAuditEvents) || executionAuditEvents.length > LIMITS.executionAuditEvents) {
    throw new Error('backup_snapshot_dataset_limits_invalid');
  }

  const taskIds = new Set<string>();
  for (const item of tasks) {
    if (!record(item) || !exactKeys(item, ['id', 'userId', 'goal', 'status', 'providerId', 'capabilityId',
      'approvedAt', 'sourceCommitSha', 'failureCode', 'createdAt', 'updatedAt']) ||
      !validText(item.id, 64) || !UUID.test(item.id) || taskIds.has(item.id) ||
      item.userId !== expectedOwnerId || !validText(item.goal, 4000) ||
      typeof item.status !== 'string' || !TASK_STATUSES.has(item.status) ||
      (item.providerId !== null && (typeof item.providerId !== 'string' || !PROVIDERS.has(item.providerId))) ||
      (item.capabilityId !== null && !validText(item.capabilityId, 256)) ||
      (item.approvedAt !== null && !validDate(item.approvedAt)) ||
      (item.sourceCommitSha !== null && (typeof item.sourceCommitSha !== 'string' || !SHA.test(item.sourceCommitSha))) ||
      (item.failureCode !== null && !validText(item.failureCode, 128)) ||
      !validDate(item.createdAt) || !validDate(item.updatedAt)) {
      throw new Error('backup_snapshot_task_invalid');
    }
    taskIds.add(item.id);
  }

  const eventIds = new Set<string>();
  for (const item of taskEvents) {
    if (!record(item) || !exactKeys(item, ['id', 'taskId', 'actorUserId', 'eventType', 'fromStatus', 'toStatus', 'createdAt']) ||
      !validText(item.id, 64) || !UUID.test(item.id) || eventIds.has(item.id) ||
      !validText(item.taskId, 64) || !taskIds.has(item.taskId) ||
      item.actorUserId !== expectedOwnerId || !validText(item.eventType, 128) ||
      (item.fromStatus !== null && (typeof item.fromStatus !== 'string' || !TASK_STATUSES.has(item.fromStatus))) ||
      (item.toStatus !== null && (typeof item.toStatus !== 'string' || !TASK_STATUSES.has(item.toStatus))) ||
      !validDate(item.createdAt)) {
      throw new Error('backup_snapshot_task_event_invalid');
    }
    eventIds.add(item.id);
  }

  const gateIds = new Set<string>();
  for (const item of securityGateRuns) {
    if (!record(item) || !exactKeys(item, ['id', 'repository', 'workflowId', 'dispatchRef', 'headSha', 'runId',
      'status', 'conclusion', 'verificationReason', 'createdAt', 'updatedAt', 'verifiedAt']) ||
      !validText(item.id, 64) || !UUID.test(item.id) || gateIds.has(item.id) ||
      !validText(item.repository, 256) || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(item.repository) ||
      typeof item.workflowId !== 'number' || !Number.isSafeInteger(item.workflowId) || item.workflowId <= 0 ||
      !validText(item.dispatchRef, 128) || !validText(item.headSha, 64) || !SHA.test(item.headSha) ||
      (item.runId !== null && (typeof item.runId !== 'number' || !Number.isSafeInteger(item.runId) || item.runId <= 0)) ||
      typeof item.status !== 'string' || !GATE_STATUSES.has(item.status) ||
      (item.conclusion !== null && !validText(item.conclusion, 64)) ||
      (item.verificationReason !== null && !validText(item.verificationReason, 128)) ||
      !validDate(item.createdAt) || !validDate(item.updatedAt) ||
      (item.verifiedAt !== null && !validDate(item.verifiedAt))) {
      throw new Error('backup_snapshot_security_gate_run_invalid');
    }
    gateIds.add(item.id);
  }

  const auditIds = new Set<string>();
  for (const item of executionAuditEvents) {
    if (!record(item) || !exactKeys(item, ['id', 'providerId', 'capabilityId', 'idempotencyKey', 'phase', 'outcomeCode', 'createdAt']) ||
      !validText(item.id, 64) || !UUID.test(item.id) || auditIds.has(item.id) ||
      typeof item.providerId !== 'string' || !PROVIDERS.has(item.providerId) ||
      !validText(item.capabilityId, 256) || !validText(item.idempotencyKey, 128) ||
      typeof item.phase !== 'string' || !AUDIT_PHASES.has(item.phase) ||
      (item.phase === 'failed' ? !validText(item.outcomeCode, 128) : item.outcomeCode !== null) ||
      !validDate(item.createdAt)) {
      throw new Error('backup_snapshot_execution_audit_invalid');
    }
    auditIds.add(item.id);
  }

  return {
    valid: true,
    schemaVersion: 2,
    counts: {
      tasks: tasks.length,
      taskEvents: taskEvents.length,
      securityGateRuns: securityGateRuns.length,
      executionAuditEvents: executionAuditEvents.length,
    },
  };
}
