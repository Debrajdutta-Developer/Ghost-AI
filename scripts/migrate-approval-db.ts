import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationPath = path.join(root, 'docs', 'migrations', '001_human_approval.sql');

async function main(): Promise<void> {
  const connectionString = process.env.GHOST_APPROVAL_DATABASE_URL?.trim();
  if (!connectionString) throw new Error('GHOST_APPROVAL_DATABASE_URL is required');
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('GHOST_APPROVAL_DATABASE_URL must use PostgreSQL');
  }

  const sql = await readFile(migrationPath, 'utf8');
  const localHost = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  const allowLocalPlaintext =
    process.env.NODE_ENV === 'test' &&
    process.env.GHOST_APPROVAL_ALLOW_LOCAL_PLAINTEXT === 'true' &&
    localHost;
  const pool = new Pool({
    connectionString,
    // Production and all non-loopback hosts always require verified TLS.
    // Plaintext is opt-in only for an explicitly marked local test database.
    ssl: allowLocalPlaintext ? false : { rejectUnauthorized: true },
    max: 1,
    connectionTimeoutMillis: 5000,
    application_name: 'ghost-ai-approval-migrator',
  });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    process.stdout.write('Approval schema migration applied successfully.\n');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`Approval migration failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
    process.exitCode = 1;
  });
}
