import { Pool } from 'pg';
import type { KnowledgeSourceSnapshot } from './citation-integrity.ts';

export interface PersistedKnowledgeSourceSnapshot {
  sourceId: string;
  version: number;
  retrievedAt: string;
  expiresAt: string;
  contentSha256: string;
}

export interface SourceSnapshotRepository {
  persist(snapshot: KnowledgeSourceSnapshot, expiresAt: string): Promise<PersistedKnowledgeSourceSnapshot>;
  health(): Promise<void>;
  close(): Promise<void>;
}

export class PostgresSourceSnapshotRepository implements SourceSnapshotRepository {
  constructor(private readonly pool: Pool) {}

  async persist(
    snapshot: KnowledgeSourceSnapshot,
    expiresAt: string,
  ): Promise<PersistedKnowledgeSourceSnapshot> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Serialize version allocation per source ID without exposing an UPDATE path.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [snapshot.record.id]);

      const existing = await client.query<{ version: number }>(
        `SELECT version
         FROM ghost_source_snapshots
         WHERE source_id = $1
         ORDER BY version DESC
         LIMIT 1
         FOR UPDATE`,
        [snapshot.record.id],
      );
      const version = (existing.rows[0]?.version ?? 0) + 1;

      await client.query(
        `INSERT INTO ghost_source_snapshots (
          source_id, version, title, locator, publisher, published_at,
          retrieved_at, expires_at, rights_basis, content_sha256, content
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          snapshot.record.id,
          version,
          snapshot.record.title,
          snapshot.record.locator,
          snapshot.record.publisher ?? null,
          snapshot.record.publishedAt ?? null,
          snapshot.record.retrievedAt,
          expiresAt,
          snapshot.record.rightsBasis,
          snapshot.record.contentSha256,
          snapshot.content,
        ],
      );

      await client.query('COMMIT');
      return {
        sourceId: snapshot.record.id,
        version,
        retrievedAt: snapshot.record.retrievedAt,
        expiresAt,
        contentSha256: snapshot.record.contentSha256,
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async health(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createSourceSnapshotPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    ssl: { rejectUnauthorized: true },
    max: 4,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10_000,
    application_name: 'ghost-ai-source-snapshots',
  });
}
