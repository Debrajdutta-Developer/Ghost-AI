import { Client } from 'pg';
import type { CloudMeshProviderId } from '../core/types';
import type { ProviderExecutionAudit } from '../core/provider-execution';

type QueryResultLike = { rows: Array<{ id: string }> };
interface PgClientLike {
  connect(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<QueryResultLike>;
  end(): Promise<void>;
}
type PgClientFactory = (connectionString: string) => PgClientLike;

/** Durable owner-scoped audit sink. Payloads, prompts, responses and credentials are never stored. */
export class PostgresProviderExecutionAudit implements ProviderExecutionAudit {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: PgClientFactory = (connectionString) =>
      new Client({ connectionString, connectionTimeoutMillis: 5_000 }) as unknown as PgClientLike,
  ) {
    if (!connectionString.trim()) throw new Error('A database connection string is required.');
  }

  async record(event: {
    userId: string;
    providerId: CloudMeshProviderId;
    capabilityId: string;
    idempotencyKey: string;
    phase: 'started' | 'succeeded' | 'failed';
    outcomeCode?: string;
  }): Promise<void> {
    if (!event.userId.trim() || event.userId.length > 256 ||
        !event.capabilityId.trim() || event.capabilityId.length > 256 ||
        !event.idempotencyKey.trim() || event.idempotencyKey.length > 128 ||
        (event.outcomeCode !== undefined && (!event.outcomeCode.trim() || event.outcomeCode.length > 128))) {
      throw new Error('Invalid provider execution audit event.');
    }
    if ((event.phase === 'failed') !== Boolean(event.outcomeCode)) {
      throw new Error('Failure audit events require an outcome code; other phases must omit it.');
    }

    const client = this.createClient(this.connectionString);
    let connected = false;
    let transactionStarted = false;
    try {
      await client.connect();
      connected = true;
      await client.query('BEGIN');
      transactionStarted = true;
      await client.query("SELECT set_config('cloud_mesh.user_id', $1, true)", [event.userId]);
      const result = await client.query(
        `INSERT INTO cloud_mesh.execution_audit_events
          (user_id, provider_id, capability_id, idempotency_key, phase, outcome_code)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [event.userId, event.providerId, event.capabilityId, event.idempotencyKey,
          event.phase, event.outcomeCode ?? null],
      );
      if (result.rows.length !== 1) throw new Error('Audit insert returned no row.');
      await client.query('COMMIT');
      transactionStarted = false;
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      if (connected) await client.end();
    }
  }
}
