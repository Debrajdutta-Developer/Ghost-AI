import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const connectionString = process.env.GHOST_SOURCE_SNAPSHOT_DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('GHOST_SOURCE_SNAPSHOT_DATABASE_URL is required; no database was changed.');
}
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationPath = path.resolve(currentDir, '../src/cloud-mesh/db/migrations/010_conversation_storage.sql');
const sql = await fs.readFile(migrationPath, 'utf8');
const databaseHost = new URL(connectionString).hostname;
const pool = new Pool({
  connectionString,
  ssl: databaseHost === 'localhost' || databaseHost === '127.0.0.1' ? false : { rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 5000,
  application_name: 'ghost-ai-conversation-migration',
});
try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    process.stdout.write('Conversation storage migration 010 applied successfully.\n');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
