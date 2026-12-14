import test from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { PostgresSourceSnapshotRepository } from './postgres-source-snapshot-repository.ts';
import { createKnowledgeSourceSnapshot } from './citation-integrity.ts';

const connectionString = process.env.GHOST_SOURCE_TEST_DATABASE_URL;

test('PostgreSQL source snapshot repository integration', { skip: !connectionString }, async () => {
  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: true },
    max: 3,
    connectionTimeoutMillis: 5000,
    application_name: 'ghost-ai-source-snapshot-integration-test',
  });
  const repository = new PostgresSourceSnapshotRepository(pool);

  try {
    const role = await pool.query<{
      current_user: string;
      can_update: boolean;
      can_delete: boolean;
      can_truncate: boolean;
    }>(`
      SELECT current_user,
        has_table_privilege(current_user, 'ghost_source_snapshots', 'UPDATE') AS can_update,
        has_table_privilege(current_user, 'ghost_source_snapshots', 'DELETE') AS can_delete,
        has_table_privilege(current_user, 'ghost_source_snapshots', 'TRUNCATE') AS can_truncate
    `);
    assert.equal(role.rows[0].can_update, false);
    assert.equal(role.rows[0].can_delete, false);
    assert.equal(role.rows[0].can_truncate, false);

    const first = createKnowledgeSourceSnapshot({
      id: 'integration-source',
      title: 'Integration source',
      locator: 'https://example.com/source',
      retrievedAt: new Date().toISOString(),
      rightsBasis: 'Integration test source policy.',
      content: 'first snapshot',
    });
    const firstExpires = new Date(Date.now() + 86_400_000).toISOString();
    const persisted1 = await repository.persist(first, firstExpires);
    assert.equal(persisted1.version, 1);

    const second = createKnowledgeSourceSnapshot({
      ...first.record,
      retrievedAt: new Date().toISOString(),
      content: 'second snapshot',
    });
    const persisted2 = await repository.persist(second, firstExpires);
    assert.equal(persisted2.version, 2);
    assert.notEqual(persisted1.contentSha256, persisted2.contentSha256);

    await assert.rejects(
      pool.query(`UPDATE ghost_source_snapshots SET title = 'tampered' WHERE source_id = 'integration-source'`),
      /append-only/,
    );
    await assert.rejects(
      pool.query(`DELETE FROM ghost_source_snapshots WHERE source_id = 'integration-source'`),
      /append-only|permission denied/,
    );
  } finally {
    await repository.close();
  }
});
