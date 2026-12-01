import 'dotenv/config';
import { Pool } from 'pg';
import { readVerifiedAuditChainHead } from '../src/lib/security/audit-anchor.ts';

async function main(): Promise<void> {
  const databaseUrl = process.env.GHOST_APPROVAL_DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('GHOST_APPROVAL_DATABASE_URL is required');
  const parsed = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('approval_database_url_must_be_postgresql');
  }
  if (process.env.NODE_ENV !== 'test' || process.env.GHOST_APPROVAL_ALLOW_LOCAL_PLAINTEXT !== 'true') {
    if (parsed.protocol === 'postgres:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1' && parsed.hostname !== '::1') {
      // The Pool below always verifies TLS for non-test/non-loopback connections.
    }
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: {
      rejectUnauthorized: true,
    },
    max: 1,
    connectionTimeoutMillis: 5000,
    application_name: 'ghost-ai-approval-preflight',
  });

  try {
    const tables = await pool.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('ghost_approval_requests', 'ghost_approval_audit_events')
      ORDER BY table_name
    `);
    const tableNames = tables.rows.map((row) => row.table_name);
    if (tableNames.length !== 2) throw new Error('approval_schema_incomplete');

    const privileges = await pool.query<{
      current_user: string;
      can_select_requests: boolean;
      can_insert_requests: boolean;
      can_update_requests: boolean;
      can_delete_requests: boolean;
      can_select_audit: boolean;
      can_insert_audit: boolean;
      can_update_audit: boolean;
      can_delete_audit: boolean;
      can_truncate_audit: boolean;
    }>(`
      SELECT
        current_user,
        has_table_privilege(current_user, 'ghost_approval_requests', 'SELECT') AS can_select_requests,
        has_table_privilege(current_user, 'ghost_approval_requests', 'INSERT') AS can_insert_requests,
        has_table_privilege(current_user, 'ghost_approval_requests', 'UPDATE') AS can_update_requests,
        has_table_privilege(current_user, 'ghost_approval_requests', 'DELETE') AS can_delete_requests,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'SELECT') AS can_select_audit,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'INSERT') AS can_insert_audit,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'UPDATE') AS can_update_audit,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'DELETE') AS can_delete_audit,
        has_table_privilege(current_user, 'ghost_approval_audit_events', 'TRUNCATE') AS can_truncate_audit
    `);
    const p = privileges.rows[0];
    if (!p) throw new Error('approval_runtime_identity_missing');
    if (!p.can_select_requests || !p.can_insert_requests || !p.can_update_requests || p.can_delete_requests) {
      throw new Error('approval_request_privileges_invalid');
    }
    if (!p.can_select_audit || !p.can_insert_audit || p.can_update_audit || p.can_delete_audit || p.can_truncate_audit) {
      throw new Error('approval_audit_privileges_invalid');
    }

    const head = await readVerifiedAuditChainHead(pool);
    process.stdout.write(JSON.stringify({
      status: 'ready',
      databaseUser: p.current_user,
      schema: 'ok',
      privileges: 'least-privilege',
      auditChain: 'verified',
      sequence: head.sequence,
      headHash: head.headHash,
    }) + '\n');
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && process.argv[1].endsWith('verify-approval-db.ts')) {
  main().catch((error) => {
    process.stderr.write(`Approval DB preflight failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
    process.exitCode = 1;
  });
}
