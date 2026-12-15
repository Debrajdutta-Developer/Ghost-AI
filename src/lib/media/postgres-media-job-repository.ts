import type { Pool, PoolClient, QueryResultRow } from 'pg';
import type {
  MediaGenerationRequest,
  MediaJobRecord,
  MediaJobStatus,
} from './media-contract.ts';

export interface MediaJobRepository {
  submit(userId: string, request: MediaGenerationRequest): Promise<{ job: MediaJobRecord; created: boolean }>;
  get(userId: string, jobId: string): Promise<MediaJobRecord | null>;
  cancelQueued(userId: string, jobId: string): Promise<boolean>;
  cancel(userId: string, jobId: string): Promise<boolean>;
  listLibrary(userId: string): Promise<Array<{ id: string; jobId: string; mediaType: MediaJobRecord['mediaType']; filename: string; mimeType: string; sizeBytes: number; objectKey: string; createdAt: string }>>;
}

interface MediaJobRow extends QueryResultRow {
  options_match?: boolean;
  id: string;
  owner_id: string;
  media_type: MediaJobRecord['mediaType'];
  prompt: string;
  model_id: string;
  status: MediaJobStatus;
  retention: MediaJobRecord['retention'];
  idempotency_key: string;
  request_options: Record<string, unknown>;
  attempt: number;
  max_attempts: number;
  worker_id: string | null;
  lease_expires_at: Date | string | null;
  output_object_key: string | null;
  output_mime_type: string | null;
  error_code: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  expires_at: Date | string | null;
}

function iso(value: Date | string | null): string | undefined {
  if (value === null) return undefined;
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function mapRow(row: MediaJobRow): MediaJobRecord {
  return {
    id: row.id,
    userId: row.owner_id,
    mediaType: row.media_type,
    prompt: row.prompt,
    modelId: row.model_id,
    status: row.status,
    retention: row.retention,
    idempotencyKey: row.idempotency_key,
    attempt: row.attempt,
    maxAttempts: row.max_attempts,
    ...(row.worker_id ? { workerId: row.worker_id } : {}),
    ...(row.lease_expires_at ? { leaseExpiresAt: iso(row.lease_expires_at) } : {}),
    ...(row.output_object_key ? { outputObjectKey: row.output_object_key } : {}),
    ...(row.output_mime_type ? { outputMimeType: row.output_mime_type } : {}),
    ...(row.error_code ? { errorCode: row.error_code } : {}),
    createdAt: iso(row.created_at)!,
    updatedAt: iso(row.updated_at)!,
    ...(row.expires_at ? { expiresAt: iso(row.expires_at) } : {}),
  };
}

const RETURNING = `
  id, owner_id, media_type, prompt, model_id, status, retention,
  idempotency_key, request_options, attempt, max_attempts, worker_id,
  lease_expires_at, output_object_key, output_mime_type, error_code,
  created_at, updated_at, expires_at
`;

export class PostgresMediaJobRepository implements MediaJobRepository {
  constructor(private readonly pool: Pool) {}

  private async scoped<T>(userId: string, work: (client: PoolClient) => Promise<T>): Promise<T> {
    if (!userId || userId.length > 256) throw new Error('invalid_media_job_owner');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.ghost_user_id', $1, true)", [userId]);
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  submit(userId: string, request: MediaGenerationRequest): Promise<{ job: MediaJobRecord; created: boolean }> {
    return this.scoped(userId, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [userId]);
      const inserted = await client.query<MediaJobRow>(
        `INSERT INTO public.ghost_media_jobs
          (owner_id, media_type, prompt, model_id, retention, idempotency_key, request_options)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)
         ON CONFLICT (owner_id, idempotency_key) DO NOTHING
         RETURNING ${RETURNING}`,
        [userId, request.mediaType, request.prompt, request.modelId, request.retention,
          request.idempotencyKey, JSON.stringify(request.options ?? {})],
      );
      if (inserted.rows[0]) {
        const active = await client.query<{ active_count: number }>(
          `SELECT count(*)::int AS active_count FROM public.ghost_media_jobs
           WHERE owner_id = $1 AND status IN ('queued','claimed','running')`,
          [userId],
        );
        if ((active.rows[0]?.active_count ?? 0) > 5) throw new Error('media_user_queue_limit');
        return { job: mapRow(inserted.rows[0]), created: true };
      }

      const existing = await client.query<MediaJobRow>(
        `SELECT ${RETURNING}, request_options = $3::jsonb AS options_match
         FROM public.ghost_media_jobs
         WHERE owner_id = $1 AND idempotency_key = $2 FOR SHARE`,
        [userId, request.idempotencyKey, JSON.stringify(request.options ?? {})],
      );
      const row = existing.rows[0];
      if (!row) throw new Error('media_job_idempotency_lookup_failed');
      const sameRequest = row.media_type === request.mediaType &&
        row.prompt === request.prompt &&
        row.model_id === request.modelId &&
        row.retention === request.retention &&
        row.options_match === true;
      if (!sameRequest) throw new Error('idempotency_key_conflict');
      return { job: mapRow(row), created: false };
    });
  }

  get(userId: string, jobId: string): Promise<MediaJobRecord | null> {
    return this.scoped(userId, async (client) => {
      const result = await client.query<MediaJobRow>(
        `SELECT ${RETURNING} FROM public.ghost_media_jobs WHERE id = $1`,
        [jobId],
      );
      return result.rows[0] ? mapRow(result.rows[0]) : null;
    });
  }

  async cancelQueued(userId: string, jobId: string): Promise<boolean> {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        `UPDATE public.ghost_media_jobs
         SET status = 'cancelled', updated_at = now()
         WHERE id = $1 AND status = 'queued'`,
        [jobId],
      );
      return result.rowCount === 1;
    });
  }
  
  async cancel(userId: string, jobId: string): Promise<boolean> {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        `UPDATE public.ghost_media_jobs
         SET status = 'cancelled', worker_id = NULL, lease_expires_at = NULL, updated_at = now()
         WHERE id = $1 AND status IN ('queued','claimed','running')`,
        [jobId],
      );
      return result.rowCount === 1;
    });
  }
  
  listLibrary(userId: string) {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        `SELECT id, job_id AS "jobId", media_type AS "mediaType", filename,
          mime_type AS "mimeType", size_bytes AS "sizeBytes", object_key AS "objectKey",
          created_at AS "createdAt"
         FROM public.ghost_media_library_items
         ORDER BY created_at DESC LIMIT 200`,
      );
      return result.rows.map((row) => ({ ...row, sizeBytes: Number(row.sizeBytes) })) as Array<{ id: string; jobId: string; mediaType: MediaJobRecord['mediaType']; filename: string; mimeType: string; sizeBytes: number; objectKey: string; createdAt: string }>;
    });
  }
}
