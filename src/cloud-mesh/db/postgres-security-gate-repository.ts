import { Client } from 'pg';

export interface SecurityGateRun {
  id: string;
  userId: string;
  repository: string;
  workflowId: number;
  runId: number | null;
  headSha: string;
  eventName: 'workflow_dispatch';
  dispatchRef: string;
  status: 'dispatching' | 'dispatch_failed' | 'dispatched' | 'requested' | 'verified' | 'failed';
}

type Row = {
  id: string; user_id: string; repository: string; workflow_id: string | number;
  run_id: string | number | null; head_sha: string; event_name: 'workflow_dispatch'; dispatch_ref: string; status: SecurityGateRun['status'];
};
type QueryResult<T> = { rows: T[] };
interface PgClientLike {
  connect(): Promise<void>;
  query<T = Row>(sql: string, values?: unknown[]): Promise<QueryResult<T>>;
  end(): Promise<void>;
}
type ClientFactory = (connectionString: string) => PgClientLike;

const toRun = (row: Row): SecurityGateRun => ({
  id: row.id, userId: row.user_id, repository: row.repository,
  workflowId: Number(row.workflow_id), runId: row.run_id === null ? null : Number(row.run_id),
  headSha: row.head_sha, eventName: row.event_name, status: row.status, dispatchRef: row.dispatch_ref,
});

/** Owner-scoped dispatch records plus narrowly scoped SECURITY DEFINER webhook operations. */
export class PostgresSecurityGateRepository {
  constructor(private readonly connectionString: string, private readonly createClient: ClientFactory =
    (connection) => new Client({ connectionString: connection, connectionTimeoutMillis: 5000 }) as unknown as PgClientLike) {
    if (!connectionString.trim()) throw new Error('A database connection string is required.');
  }

  async createDispatch(input: {
    userId: string; idempotencyKey: string; repository: string;
    workflowId: number; dispatchRef: string; headSha: string;
  }): Promise<SecurityGateRun> {
    if (!input.userId.trim() || input.userId.length > 256 ||
        !/^[A-Za-z0-9_-]{16,128}$/.test(input.idempotencyKey) ||
        !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(input.repository) ||
        !Number.isSafeInteger(input.workflowId) || input.workflowId <= 0 ||
        !/^[A-Za-z0-9_./-]{1,128}$/.test(input.dispatchRef) ||
        !/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(input.headSha)) {
      throw new Error('Invalid security gate dispatch request.');
    }
    return this.transaction(input.userId, async (client) => {
      const result = await client.query<Row>(
        `INSERT INTO cloud_mesh.security_gate_runs
         (user_id, idempotency_key, repository, workflow_id, dispatch_ref, head_sha, event_name, status)
         VALUES ($1,$2,$3,$4,$5,$6,'workflow_dispatch','dispatching')
         ON CONFLICT (user_id, idempotency_key) DO UPDATE
         SET updated_at = cloud_mesh.security_gate_runs.updated_at
         RETURNING *`,
        [input.userId, input.idempotencyKey, input.repository, input.workflowId,
          input.dispatchRef, input.headSha.toLowerCase()],
      );
      const row = result.rows[0];
      if (!row) throw new Error('Security gate dispatch record was not created.');
      if (row.repository !== input.repository || Number(row.workflow_id) !== input.workflowId ||
          row.head_sha.toLowerCase() !== input.headSha.toLowerCase() || row.dispatch_ref !== input.dispatchRef) {
        throw new Error('Idempotency key was already used for a different security gate request.');
      }
      return toRun(row);
    });
  }

  async acquireDispatchLease(userId: string, id: string): Promise<string | null> {
    return this.transaction(userId, async (client) => {
      const result = await client.query<{ dispatch_lock_token: string }>(
        `UPDATE cloud_mesh.security_gate_runs
         SET dispatch_lock_token = gen_random_uuid(),
             dispatch_lock_expires_at = now() + interval '120 seconds',
             updated_at = now()
         WHERE id = $1 AND user_id = $2 AND status = 'dispatching'
           AND (dispatch_lock_token IS NULL OR dispatch_lock_expires_at <= now())
         RETURNING dispatch_lock_token::text`,
        [id, userId],
      );
      return result.rows[0]?.dispatch_lock_token ?? null;
    });
  }

  async markDispatch(userId: string, id: string, lockToken: string, dispatched: boolean): Promise<boolean> {
    return this.transaction(userId, async (client) => {
      const result = await client.query(
        `UPDATE cloud_mesh.security_gate_runs
         SET status = $3, updated_at = now()
         SET status = $4, dispatch_lock_token = NULL, dispatch_lock_expires_at = NULL, updated_at = now()
         WHERE id = $1 AND user_id = $2 AND status = 'dispatching' AND dispatch_lock_token = $3::uuid
         RETURNING id`,
        [id, userId, lockToken, dispatched ? 'dispatched' : 'dispatch_failed'],
      );
      return result.rows.length === 1;
    });
  }

  async bindRunFromWebhook(input: {
    repository: string; workflowId: number; headSha: string; runId: number;
  }): Promise<SecurityGateRun | null> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query<Row>(
        'SELECT * FROM cloud_mesh.bind_security_gate_run($1,$2,$3,$4)',
        [input.repository, input.workflowId, input.headSha, input.runId],
      );
      return result.rows[0] ? toRun(result.rows[0]) : null;
    } finally { if (connected) await client.end(); }
  }

  async getRunForWebhook(runId: number): Promise<SecurityGateRun | null> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query<Row>(
        'SELECT * FROM cloud_mesh.get_security_gate_run_by_id($1)',
        [runId],
      );
      return result.rows[0] ? toRun(result.rows[0]) : null;
    } finally { if (connected) await client.end(); }
  }

  async recordVerification(runId: number, success: boolean, conclusion: string, reason: string): Promise<boolean> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query<{ record_security_gate_verification: boolean }>(
        'SELECT cloud_mesh.record_security_gate_verification($1,$2,$3,$4) AS record_security_gate_verification',
        [runId, success, conclusion.slice(0, 64), reason.slice(0, 128)],
      );
      return result.rows[0]?.record_security_gate_verification === true;
    } finally { if (connected) await client.end(); }
  }

  private async transaction<T>(userId: string, operation: (client: PgClientLike) => Promise<T>): Promise<T> {
    const client = this.createClient(this.connectionString);
    let connected = false; let begun = false;
    try {
      await client.connect(); connected = true;
      await client.query('BEGIN'); begun = true;
      await client.query("SELECT set_config('cloud_mesh.user_id', $1, true)", [userId]);
      const value = await operation(client);
      await client.query('COMMIT'); begun = false;
      return value;
    } catch (error) {
      if (begun) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { if (connected) await client.end(); }
  }
}
