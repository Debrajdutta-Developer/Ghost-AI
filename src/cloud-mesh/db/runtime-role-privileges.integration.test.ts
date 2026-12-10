import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;

test('restricted runtime role has Cloud-Mesh access without RLS bypass', { skip: !connectionString }, async () => {
  const client = new Client({ connectionString: connectionString! });
  await client.connect();
  try {
    const result = await client.query<{
      role_name: string; bypass_rls: boolean; schema_usage: boolean;
      tasks_select: boolean; tasks_insert: boolean; credentials_select: boolean;
    }>(
      `SELECT current_user AS role_name,
        r.rolbypassrls AS bypass_rls,
        has_schema_privilege(current_user, 'cloud_mesh', 'USAGE') AS schema_usage,
        has_table_privilege(current_user, 'cloud_mesh.tasks', 'SELECT') AS tasks_select,
        has_table_privilege(current_user, 'cloud_mesh.tasks', 'INSERT') AS tasks_insert,
        has_table_privilege(current_user, 'cloud_mesh.encrypted_credentials', 'SELECT') AS credentials_select
       FROM pg_roles r WHERE r.rolname = current_user`
    );
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].bypass_rls, false);
    assert.equal(result.rows[0].schema_usage, true);
    assert.equal(result.rows[0].tasks_select, true);
    assert.equal(result.rows[0].tasks_insert, true);
    assert.equal(result.rows[0].credentials_select, true);
  } finally {
    await client.end();
  }
});
