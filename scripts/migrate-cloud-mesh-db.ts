import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Client } from 'pg';

const connectionString = process.env.CLOUD_MESH_DATABASE_URL;

if (process.env.NODE_ENV === 'production') {
  throw new Error('Cloud-Mesh migrations cannot run with NODE_ENV=production.');
}
if (process.env.CLOUD_MESH_ALLOW_MIGRATION !== 'true') {
  throw new Error('Set CLOUD_MESH_ALLOW_MIGRATION=true only for an approved disposable/test database.');
}
if (!connectionString) {
  throw new Error('CLOUD_MESH_DATABASE_URL is required.');
}

const migrationPath = resolve(
  process.cwd(),
  'src/cloud-mesh/db/migrations/001_cloud_mesh_core.sql',
);
const migrationSql = await readFile(migrationPath, 'utf8');
const client = new Client({
  connectionString,
  connectionTimeoutMillis: 5_000,
});

await client.connect();
try {
  await client.query('BEGIN');
  await client.query(migrationSql);
  await client.query('COMMIT');
  process.stdout.write('Cloud-Mesh core migration applied successfully.\n');
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
