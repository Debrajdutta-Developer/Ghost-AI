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

const migrations = [
  '001_cloud_mesh_core.sql',
  '002_provider_grants_vault.sql',
  '003_oauth_state_store.sql',
  '004_oauth_grant_binding.sql',
  '005_provider_identity_refresh_lease.sql',
  '006_security_gate_runs.sql',
  '007_execution_audit_events.sql',
  '008_restrict_security_definer_execution.sql',
  '009_runtime_role_privileges.sql',
  '017_render_vercel_provider_ids.sql',
];
const client = new Client({
  connectionString,
  connectionTimeoutMillis: 5_000,
});

await client.connect();
try {
  await client.query('BEGIN');
  for (const filename of migrations) {
    const migrationPath = resolve(process.cwd(), 'src/cloud-mesh/db/migrations', filename);
    const migrationSql = await readFile(migrationPath, 'utf8');
    await client.query(migrationSql);
    process.stdout.write(`Applied Cloud-Mesh migration: ${filename}\n`);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
