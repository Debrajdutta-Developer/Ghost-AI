import { Client } from 'pg';
import type {
  CloudMeshProviderId,
  IdempotencyClaim,
  IdempotencyRecord,
  IdempotencyStatus,
} from '../core/types';
import type {
  IdempotencyClaimResult,
  IdempotencyLedger,
} from '../core/idempotency-ledger';

type IdempotencyRow = {
  user_id: string;
  provider_id: string;
  capability_id: string;
  idempotency_key: string;
  request_hash: string;
  status: string;
  created_at: Date | string;
  updated_at: Date | string;
  result_json: unknown | null;
  failure_code: string | null;
};

type QueryResultLike = { rows: IdempotencyRow[] };

interface PgClientLike {
  connect(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<QueryResultLike>;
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

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Database returned an invalid timestamp.');
  return date.toISOString();
}

function toRecord(row: IdempotencyRow): IdempotencyRecord {
  return {
    userId: row.user_id,
    providerId: row.provider_id as CloudMeshProviderId,
    capabilityId: row.capability_id,
    key: row.idempotency_key,
    requestHash: row.request_hash,
    status: row.status as IdempotencyStatus,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    ...(row.result_json === null ? {} : { result: row.result_json }),
    ...(row.failure_code === null ? {} : { failureCode: row.failure_code }),
  };
}

/**
 * Production Neon/PostgreSQL adapter.
 *
 * Each operation uses a short-lived Client, a transaction-local user identity,
 * and database RLS. In Cloudflare Workers, pass the Hyperdrive connection string.
 */
export class PostgresIdempotencyLedger implements IdempotencyLedger {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: PgClientFactory = defaultClientFactory,
  ) {
    if (!connectionString.trim()) throw new Error('A database connection string is required.');
  }

  async claim(
    input: IdempotencyClaim,
    now = new Date().toISOString(),
  ): Promise<IdempotencyClaimResult> {
    this.validate(input);
    const timestamp = this.timestamp(now);

    return this.withUserTransaction(input.userId, async (client) => {
      const inserted = await client.query(
        `INSERT INTO cloud_mesh.idempotency_records
          (user_id, provider_id, capability_id, idempotency_key, request_hash, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'in_progress', $6::timestamptz, $6::timestamptz)
         ON CONFLICT (user_id, provider_id, capability_id, idempotency_key) DO NOTHING
         RETURNING *`,
        [
          input.userId,
          input.providerId,
          input.capabilityId,
          input.key,
          input.requestHash,
          timestamp,
        ],
      );

      if (inserted.rows[0]) {
        return { outcome: 'claimed', record: toRecord(inserted.rows[0]) };
      }

      const existing = await client.query(
        `SELECT * FROM cloud_mesh.idempotency_records
         WHERE user_id = $1 AND provider_id = $2 AND capability_id = $3 AND idempotency_key = $4
         LIMIT 1`,
        [input.userId, input.providerId, input.capabilityId, input.key],
      );

      const row = existing.rows[0];
      if (!row) throw new Error('Idempotency conflict could not be resolved.');
      const record = toRecord(row);

      if (record.requestHash !== input.requestHash) {
        return { outcome: 'conflict', record };
      }

      return { outcome: record.status, record };
    });
  }

  async complete(
    input: IdempotencyClaim,
    result: unknown,
    now = new Date().toISOString(),
  ): Promise<IdempotencyRecord> {
    this.validate(input);
    const serialized = JSON.stringify(result);
    if (serialized === undefined || new TextEncoder().encode(serialized).byteLength > 65_536) {
      throw new Error('Idempotency result must be JSON-serializable and no larger than 64 KiB.');
    }

    return this.update(input, now, async (client, timestamp) => {
      const response = await client.query(
        `UPDATE cloud_mesh.idempotency_records
         SET status = 'completed', result_json = $5::jsonb, failure_code = NULL, updated_at = $6::timestamptz
         WHERE user_id = $1 AND provider_id = $2 AND capability_id = $3
           AND idempotency_key = $4 AND request_hash = $7 AND status = 'in_progress'
         RETURNING *`,
        [
          input.userId,
          input.providerId,
          input.capabilityId,
          input.key,
          serialized,
          timestamp,
          input.requestHash,
        ],
      );
      return response.rows[0];
    });
  }

  async fail(
    input: IdempotencyClaim,
    failureCode: string,
    now = new Date().toISOString(),
  ): Promise<IdempotencyRecord> {
    this.validate(input);
    const safeFailureCode = failureCode.trim();
    if (!safeFailureCode || safeFailureCode.length > 128) {
      throw new Error('A failure code between 1 and 128 characters is required.');
    }

    return this.update(input, now, async (client, timestamp) => {
      const response = await client.query(
        `UPDATE cloud_mesh.idempotency_records
         SET status = 'failed', result_json = NULL, failure_code = $5, updated_at = $6::timestamptz
         WHERE user_id = $1 AND provider_id = $2 AND capability_id = $3
           AND idempotency_key = $4 AND request_hash = $7 AND status = 'in_progress'
         RETURNING *`,
        [
          input.userId,
          input.providerId,
          input.capabilityId,
          input.key,
          safeFailureCode,
          timestamp,
          input.requestHash,
        ],
      );
      return response.rows[0];
    });
  }

  private async update(
    input: IdempotencyClaim,
    now: string,
    operation: (client: PgClientLike, timestamp: string) => Promise<IdempotencyRow | undefined>,
  ): Promise<IdempotencyRecord> {
    const timestamp = this.timestamp(now);
    return this.withUserTransaction(input.userId, async (client) => {
      const row = await operation(client, timestamp);
      if (!row) throw new Error('No matching in-progress idempotency claim exists.');
      return toRecord(row);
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
      if (transactionStarted) {
        await client.query('ROLLBACK').catch(() => undefined);
      }
      throw error;
    } finally {
      if (connected) await client.end();
    }
  }

  private validate(input: IdempotencyClaim): void {
    if (![input.userId, input.capabilityId, input.key, input.requestHash].every((value) => value.trim())) {
      throw new Error('Idempotency claim fields must not be blank.');
    }
    if (!PROVIDERS.has(input.providerId)) throw new Error('Unknown Cloud-Mesh provider.');
    if (input.userId.length > 256 || input.capabilityId.length > 256) {
      throw new Error('Idempotency claim identity fields exceed their maximum length.');
    }
    if (input.key.length > 128 || input.requestHash.length > 128) {
      throw new Error('Idempotency key or request hash exceeds its maximum length.');
    }
  }

  private timestamp(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error('A valid ISO timestamp is required.');
    return date.toISOString();
  }
}
