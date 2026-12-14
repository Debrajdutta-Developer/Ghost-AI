import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';

const connectionString = process.env.CLOUD_MESH_TEST_DATABASE_URL;

test('Cloud-Mesh SECURITY DEFINER functions are not executable by PUBLIC and remain available to runtime', {
  skip: !connectionString,
}, async () => {
  const client = new Client({ connectionString: connectionString! });
  await client.connect();
  try {
    const result = await client.query<{ function_name: string; public_can_execute: boolean; current_role_can_execute: boolean }>(
      `SELECT p.proname AS function_name,
        EXISTS (
          SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        ) AS public_can_execute,
        has_function_privilege(current_user, p.oid, 'EXECUTE') AS current_role_can_execute
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'cloud_mesh'
         AND p.proname IN (
           'consume_oauth_state', 'bind_security_gate_run',
           'get_security_gate_run_by_id', 'record_security_gate_verification'
         )`
    );
    assert.equal(result.rows.length, 4);
    for (const row of result.rows) {
      assert.equal(row.public_can_execute, false, row.function_name + ' must not be public');
      assert.equal(row.current_role_can_execute, true, row.function_name + ' must be executable by the runtime role');
    }
  } finally {
    await client.end();
  }
});
