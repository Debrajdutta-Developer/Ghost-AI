import 'dotenv/config';
import { Pool } from 'pg';

const connectionString = process.env.GHOST_SOURCE_SNAPSHOT_DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('GHOST_SOURCE_SNAPSHOT_DATABASE_URL is required.');
}

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 5000,
  application_name: 'ghost-ai-source-snapshot-retention',
});

try {
  const result = await pool.query<{ purged: number }>(
    'SELECT ghost_purge_expired_source_snapshots() AS purged',
  );
  console.log(`Purged ${result.rows[0]?.purged ?? 0} expired source snapshot(s).`);
} finally {
  await pool.end();
}
