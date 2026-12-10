import { Client } from 'pg';
import type {
  CloudMeshProviderId,
  CloudMeshTask,
  CloudMeshTaskStatus,
} from '../core/types';
import { transitionCloudMeshTask } from '../core/task-state-machine';

type TaskRow = {
  id: string;
  user_id: string;
  goal: string;
  status: string;
  provider_id: string | null;
  capability_id: string | null;
  approved_at: Date | string | null;
  source_commit_sha: string | null;
  failure_code: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

type QueryResultLike<Row> = { rows: Row[] };

interface PgClientLike {
  connect(): Promise<void>;
  query<Row = TaskRow>(sql: string, values?: unknown[]): Promise<QueryResultLike<Row>>;
  end(): Promise<void>;
}

type PgClientFactory = (connectionString: string) => PgClientLike;

const PROVIDERS = new Set<CloudMeshProviderId>([
  'github',
  'cloudflare',
  'google-drive',
  'neon',
]);

function defaultClientFactory(connectionString: string): PgClientLike {
  return new Client({
    connectionString,
    connectionTimeoutMillis: 5_000,
  }) as unknown as PgClientLike;
}

function iso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Database returned an invalid timestamp.');
  return date.toISOString();
}

function toTask(row: TaskRow): CloudMeshTask {
  return {
    id: row.id,
    userId: row.user_id,
    goal: row.goal,
    status: row.status as CloudMeshTaskStatus,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    ...(row.provider_id ? { providerId: row.provider_id as CloudMeshProviderId } : {}),
    ...(row.capability_id ? { capabilityId: row.capability_id } : {}),
    ...(row.approved_at ? { approvedAt: iso(row.approved_at) } : {}),
    ...(row.source_commit_sha ? { sourceCommitSha: row.source_commit_sha } : {}),
    ...(row.failure_code ? { failureCode: row.failure_code } : {}),
  };
}

function serializeMetadata(metadata: Record<string, unknown> = {}): string {
  const serialized = JSON.stringify(metadata);
  if (serialized === undefined || new TextEncoder().encode(serialized).byteLength > 16_384) {
    throw new Error('Task event metadata must be JSON-serializable and no larger than 16 KiB.');
  }
  return serialized;
}

export class CloudMeshTaskNotFoundError extends Error {
  constructor() {
    super('Cloud-Mesh task was not found for this user.');
    this.name = 'CloudMeshTaskNotFoundError';
  }
}

/**
 * Durable task repository. Every operation sets a transaction-local user ID;
 * PostgreSQL RLS remains the final ownership boundary.
 */
export class PostgresCloudMeshTaskRepository {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: PgClientFactory = defaultClientFactory,
  ) {
    if (!connectionString.trim()) throw new Error('A database connection string is required.');
  }

  async createTask(
    input: {
      userId: string;
      goal: string;
      providerId?: CloudMeshProviderId;
      capabilityId?: string;
    },
    now = new Date().toISOString(),
  ): Promise<CloudMeshTask> {
    this.validateUserId(input.userId);
    const goal = input.goal.trim();
    if (!goal || goal.length > 4_000) throw new Error('Task goal must be between 1 and 4000 characters.');
    if (input.providerId && !PROVIDERS.has(input.providerId)) throw new Error('Unknown Cloud-Mesh provider.');
    if (input.capabilityId && input.capabilityId.length > 256) throw new Error('Capability ID is too long.');
    const timestamp = this.timestamp(now);

    return this.withUserTransaction(input.userId, async (client) => {
      const created = await client.query<TaskRow>(
        `INSERT INTO cloud_mesh.tasks
          (user_id, goal, status, provider_id, capability_id, created_at, updated_at)
         VALUES ($1, $2, 'planned', $3, $4, $5::timestamptz, $5::timestamptz)
         RETURNING *`,
        [input.userId, goal, input.providerId ?? null, input.capabilityId ?? null, timestamp],
      );
      const row = created.rows[0];
      if (!row) throw new Error('Cloud-Mesh task insert returned no row.');

      await client.query(
        `INSERT INTO cloud_mesh.task_events
          (task_id, actor_user_id, event_type, from_status, to_status, metadata, created_at)
         VALUES ($1, $2, 'task_created', NULL, 'planned', '{}'::jsonb, $3::timestamptz)`,
        [row.id, input.userId, timestamp],
      );

      return toTask(row);
    });
  }

  async getTask(userId: string, taskId: string): Promise<CloudMeshTask | null> {
    this.validateUserId(userId);
    if (!taskId.trim()) throw new Error('Task ID is required.');

    return this.withUserTransaction(userId, async (client) => {
      const result = await client.query<TaskRow>(
        'SELECT * FROM cloud_mesh.tasks WHERE id = $1 AND user_id = $2 LIMIT 1',
        [taskId, userId],
      );
      return result.rows[0] ? toTask(result.rows[0]) : null;
    });
  }

  async transitionTask(
    input: {
      userId: string;
      taskId: string;
      nextStatus: CloudMeshTaskStatus;
      approvalGranted?: boolean;
      metadata?: Record<string, unknown>;
    },
    now = new Date().toISOString(),
  ): Promise<CloudMeshTask> {
    this.validateUserId(input.userId);
    if (!input.taskId.trim()) throw new Error('Task ID is required.');
    const timestamp = this.timestamp(now);
    const metadata = serializeMetadata(input.metadata);

    return this.withUserTransaction(input.userId, async (client) => {
      const selected = await client.query<TaskRow>(
        'SELECT * FROM cloud_mesh.tasks WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [input.taskId, input.userId],
      );
      const currentRow = selected.rows[0];
      if (!currentRow) throw new CloudMeshTaskNotFoundError();

      const current = toTask(currentRow);
      const next = transitionCloudMeshTask(
        current,
        input.nextStatus,
        timestamp,
        { approvalGranted: input.approvalGranted },
      );

      const updated = await client.query<TaskRow>(
        `UPDATE cloud_mesh.tasks
         SET status = $3, approved_at = $4::timestamptz, failure_code = $5, updated_at = $6::timestamptz
         WHERE id = $1 AND user_id = $2 AND status = $7
         RETURNING *`,
        [
          input.taskId,
          input.userId,
          next.status,
          next.approvedAt ?? null,
          next.failureCode ?? null,
          timestamp,
          current.status,
        ],
      );
      const row = updated.rows[0];
      if (!row) throw new Error('Cloud-Mesh task changed during transition; retry after reloading.');

      await client.query(
        `INSERT INTO cloud_mesh.task_events
          (task_id, actor_user_id, event_type, from_status, to_status, metadata, created_at)
         VALUES ($1, $2, 'status_transition', $3, $4, $5::jsonb, $6::timestamptz)`,
        [row.id, input.userId, current.status, next.status, metadata, timestamp],
      );

      return toTask(row);
    });
  }

  private async withUserTransaction<T>(
    userId: string,
    operation: (client: PgClientLike) => Promise<T>,
  ): Promise<T> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    let transactionStarted = false;

    try {
      await client.connect();
      connected = true;
      await client.query('BEGIN');
      transactionStarted = true;
      await client.query(
        "SELECT set_config('cloud_mesh.user_id', $1, true)",
        [userId],
      );
      const result = await operation(client);
      await client.query('COMMIT');
      transactionStarted = false;
      return result;
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      if (connected) await client.end();
    }
  }

  private validateUserId(userId: string): void {
    if (!userId.trim() || userId.length > 256) throw new Error('A valid user ID is required.');
  }

  private timestamp(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error('A valid ISO timestamp is required.');
    return date.toISOString();
  }
}
