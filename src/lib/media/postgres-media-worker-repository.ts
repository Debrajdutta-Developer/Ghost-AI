import type { Pool } from 'pg';
import type { MediaJobRecord, MediaType } from './media-contract.ts';

export interface MediaWorkerClaim {
  workerId: string;
  mediaTypes: readonly MediaType[];
  modelIds: readonly string[];
  leaseSeconds?: number;
  maxConcurrentJobs?: number;
}

export interface MediaWorkerRepository {
  claimNext(input: MediaWorkerClaim): Promise<MediaJobRecord | null>;
  getActiveJob(jobId: string, workerId: string): Promise<MediaJobRecord | null>;
  start(jobId: string, workerId: string, leaseSeconds?: number): Promise<boolean>;
  heartbeat(jobId: string, workerId: string, leaseSeconds?: number): Promise<boolean>;
  complete(jobId: string, workerId: string, output: {
    objectKey: string; mimeType: string; sizeBytes: number;
  }): Promise<boolean>;
  fail(jobId: string, workerId: string, errorCode: string, retryable: boolean): Promise<'queued' | 'failed' | null>;
  requeueExpiredLeases(): Promise<number>;
}

interface WorkerJobRow {
  id: string; owner_id: string; media_type: MediaType; prompt: string; model_id: string;
  status: MediaJobRecord['status']; retention: MediaJobRecord['retention'];
  idempotency_key: string; attempt: number; max_attempts: number; worker_id: string | null;
  lease_expires_at: Date | string | null; output_object_key: string | null;
  output_mime_type: string | null; error_code: string | null;
  created_at: Date | string; updated_at: Date | string; expires_at: Date | string | null;
}

function toIso(value: Date | string | null): string | undefined {
  if (value === null) return undefined;
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function mapJob(row: WorkerJobRow): MediaJobRecord {
  return {
    id: row.id, userId: row.owner_id, mediaType: row.media_type, prompt: row.prompt,
    modelId: row.model_id, status: row.status, retention: row.retention,
    idempotencyKey: row.idempotency_key, attempt: row.attempt, maxAttempts: row.max_attempts,
    ...(row.worker_id ? { workerId: row.worker_id } : {}),
    ...(row.lease_expires_at ? { leaseExpiresAt: toIso(row.lease_expires_at) } : {}),
    ...(row.output_object_key ? { outputObjectKey: row.output_object_key } : {}),
    ...(row.output_mime_type ? { outputMimeType: row.output_mime_type } : {}),
    ...(row.error_code ? { errorCode: row.error_code } : {}),
    createdAt: toIso(row.created_at)!, updatedAt: toIso(row.updated_at)!,
    ...(row.expires_at ? { expiresAt: toIso(row.expires_at) } : {}),
  };
}

export class PostgresMediaWorkerRepository implements MediaWorkerRepository {
  constructor(private readonly pool: Pool) {}

  async claimNext(input: MediaWorkerClaim): Promise<MediaJobRecord | null> {
    if (!input.workerId || input.mediaTypes.length === 0 || input.modelIds.length === 0) {
      throw new Error('invalid_media_worker_capability');
    }
    await this.requeueExpiredLeases();
    const result = await this.pool.query<WorkerJobRow>(
      'SELECT * FROM public.ghost_media_claim_next($1,$2::text[],$3::text[],$4,$5)',
      [input.workerId, [...input.mediaTypes], [...input.modelIds], input.leaseSeconds ?? 180, input.maxConcurrentJobs ?? 1],
    );
    return result.rows[0] ? mapJob(result.rows[0]) : null;
  }

  async getActiveJob(jobId: string, workerId: string): Promise<MediaJobRecord | null> {
    const result = await this.pool.query<WorkerJobRow>(
      `SELECT * FROM public.ghost_media_jobs
       WHERE id = $1 AND worker_id = $2 AND status IN ('claimed','running')
         AND lease_expires_at > now()`,
      [jobId, workerId],
    );
    return result.rows[0] ? mapJob(result.rows[0]) : null;
  }

  private async booleanCall(sql: string, values: unknown[]): Promise<boolean> {
    const result = await this.pool.query<{ result: boolean }>(sql, values);
    return result.rows[0]?.result === true;
  }

  start(jobId: string, workerId: string, leaseSeconds = 180): Promise<boolean> {
    return this.booleanCall('SELECT public.ghost_media_start_job($1,$2,$3) AS result', [jobId, workerId, leaseSeconds]);
  }

  heartbeat(jobId: string, workerId: string, leaseSeconds = 180): Promise<boolean> {
    return this.booleanCall('SELECT public.ghost_media_heartbeat($1,$2,$3) AS result', [jobId, workerId, leaseSeconds]);
  }

  complete(jobId: string, workerId: string, output: {
    objectKey: string; mimeType: string; sizeBytes: number;
  }): Promise<boolean> {
    return this.booleanCall(
      'SELECT public.ghost_media_complete_job($1,$2,$3,$4,$5) AS result',
      [jobId, workerId, output.objectKey, output.mimeType, output.sizeBytes],
    );
  }

  async fail(jobId: string, workerId: string, errorCode: string, retryable: boolean): Promise<'queued' | 'failed' | null> {
    const result = await this.pool.query<{ result: 'queued' | 'failed' | null }>(
      'SELECT public.ghost_media_fail_job($1,$2,$3,$4) AS result',
      [jobId, workerId, errorCode, retryable],
    );
    return result.rows[0]?.result ?? null;
  }

  async requeueExpiredLeases(): Promise<number> {
    const result = await this.pool.query<{ result: number }>(
      'SELECT public.ghost_media_requeue_expired_leases() AS result',
    );
    return Number(result.rows[0]?.result ?? 0);
  }
}
