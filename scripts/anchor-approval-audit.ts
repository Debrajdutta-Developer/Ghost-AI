import 'dotenv/config';
import { Pool } from 'pg';
import { publishAuditChainHead, readVerifiedAuditChainContext } from '../src/lib/security/audit-anchor.ts';
import { classifyAuditAnchorFailure } from '../src/lib/security/audit-anchor-monitor.ts';

async function main(): Promise<void> {
  const databaseUrl = process.env.GHOST_APPROVAL_DATABASE_URL?.trim();
  const anchorUrl = process.env.GHOST_APPROVAL_ANCHOR_URL?.trim();
  const anchorToken = process.env.GHOST_APPROVAL_ANCHOR_TOKEN?.trim();
  if (!databaseUrl || !anchorUrl || !anchorToken) {
    throw new Error('GHOST_APPROVAL_DATABASE_URL, GHOST_APPROVAL_ANCHOR_URL and GHOST_APPROVAL_ANCHOR_TOKEN are required');
  }
  const parsedDatabaseUrl = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(parsedDatabaseUrl.protocol)) {
    throw new Error('approval_database_url_must_be_postgresql');
  }
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: true },
    max: 1,
    connectionTimeoutMillis: 5000,
    application_name: 'ghost-ai-audit-anchor',
  });
  try {
    const context = await readVerifiedAuditChainContext(pool);
    const receipt = await publishAuditChainHead(context.head, { url: anchorUrl, token: anchorToken }, context.previous);
    process.stdout.write(JSON.stringify({
      status: 'anchored',
      sequence: receipt.sequence,
      headHash: receipt.headHash,
      receiptId: receipt.receiptId,
      anchoredAt: receipt.anchoredAt,
    }) + '\n');
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && process.argv[1].endsWith('anchor-approval-audit.ts')) {
  main().catch((error) => {
    process.stderr.write(JSON.stringify({
      event: 'audit_anchor_failure',
      failureCode: classifyAuditAnchorFailure(error),
      occurredAt: new Date().toISOString(),
    }) + '\n');
    process.exitCode = 1;
  });
}
