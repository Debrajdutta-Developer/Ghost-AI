import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const connectionString = process.env.GHOST_SOURCE_SNAPSHOT_DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('GHOST_SOURCE_SNAPSHOT_DATABASE_URL is required.');
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationPath = path.resolve(__dirname, '../docs/migrations/002_source_snapshots.sql');
const sql = await fs.readFile(migrationPath, 'utf8');

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 5000,
  application_name: 'ghost-ai-source-snapshot-migration',
});

try {
  await pool.query(sql);
  console.log('GHOST AI source snapshot migration applied.');
} finally {
  await pool.end();
}
