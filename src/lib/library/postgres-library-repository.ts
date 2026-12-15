import type { Pool, PoolClient } from 'pg';
import { MAX_LIBRARY_FILES, MAX_LIBRARY_TOTAL_BYTES, type ValidatedLibraryUpload } from './library-validation.ts';

export interface LibraryItem {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export interface LibraryRepository {
  list(userId: string): Promise<LibraryItem[]>;
  save(userId: string, upload: ValidatedLibraryUpload): Promise<LibraryItem>;
  read(userId: string, id: string): Promise<{ item: LibraryItem; bytes: Buffer } | null>;
  remove(userId: string, id: string): Promise<boolean>;
}

export class PostgresLibraryRepository implements LibraryRepository {
  constructor(private readonly pool: Pool) {}

  private async scoped<T>(userId: string, work: (client: PoolClient) => Promise<T>): Promise<T> {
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
    } finally { client.release(); }
  }

  list(userId: string): Promise<LibraryItem[]> {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        'SELECT id, filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", sha256, created_at AS "createdAt" FROM public.ghost_library_files ORDER BY created_at DESC LIMIT 100',
      );
      return result.rows as LibraryItem[];
    });
  }

  save(userId: string, upload: ValidatedLibraryUpload): Promise<LibraryItem> {
    return this.scoped(userId, async (client) => {
      const usage = await client.query<{ file_count: number; total_bytes: string }>(
        'SELECT count(*)::int AS file_count, coalesce(sum(size_bytes), 0)::text AS total_bytes FROM public.ghost_library_files',
      );
      if (usage.rows[0].file_count >= MAX_LIBRARY_FILES || Number(usage.rows[0].total_bytes) + upload.bytes.length > MAX_LIBRARY_TOTAL_BYTES) {
        throw new Error('library_quota_exceeded');
      }
      const result = await client.query(
        'INSERT INTO public.ghost_library_files(owner_id, filename, mime_type, size_bytes, sha256, content) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", sha256, created_at AS "createdAt"',
        [userId, upload.filename, upload.mimeType, upload.bytes.length, upload.sha256, upload.bytes],
      );
      return result.rows[0] as LibraryItem;
    });
  }

  read(userId: string, id: string): Promise<{ item: LibraryItem; bytes: Buffer } | null> {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        'SELECT id, filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", sha256, created_at AS "createdAt", content FROM public.ghost_library_files WHERE id=$1',
        [id],
      );
      if (!result.rowCount) return null;
      const row = result.rows[0] as LibraryItem & { content: Buffer };
      return { item: { id: row.id, filename: row.filename, mimeType: row.mimeType, sizeBytes: row.sizeBytes, sha256: row.sha256, createdAt: row.createdAt }, bytes: row.content };
    });
  }

  remove(userId: string, id: string): Promise<boolean> {
    return this.scoped(userId, async (client) => {
      const result = await client.query('DELETE FROM public.ghost_library_files WHERE id=$1 RETURNING id', [id]);
      return result.rowCount === 1;
    });
  }
}
