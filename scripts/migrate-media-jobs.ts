import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const connectionString = process.env.GHOST_SOURCE_SNAPSHOT_DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('GHOST_SOURCE_SNAPSHOT_DATABASE_URL is required; no database was changed.');
}
const migrationsDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/cloud-mesh/db/migrations',
);
const migrationFiles = ['013_media_jobs.sql', '014_media_worker_dispatcher.sql'];
const migrations = await Promise.all(
  migrationFiles.map((file) => fs.readFile(path.join(migrationsDirectory, file), 'utf8')),
);
const host = new URL(connectionString).hostname;
const pool = new Pool({
  connectionString,
  ssl: host === 'localhost' || host === '127.0.0.1' ? false : { rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 5000,
  application_name: 'ghost-ai-media-migration',
});
try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const sql of migrations) await client.query(sql);
    await client.query('COMMIT');
    process.stdout.write('Media jobs migrations 013 and 014 applied successfully.\\n');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
