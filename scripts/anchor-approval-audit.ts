import 'dotenv/config';
import { Pool } from 'pg';
import { publishAuditChainHead, readVerifiedAuditChainContext, verifyAuditAnchorReceipt } from '../src/lib/security/audit-anchor.ts';
import { classifyAuditAnchorFailure } from '../src/lib/security/audit-anchor-monitor.ts';

async function main(): Promise<void> {
  const databaseUrl = process.env.GHOST_APPROVAL_DATABASE_URL?.trim();
  const anchorUrl = process.env.GHOST_APPROVAL_ANCHOR_URL?.trim();
  const anchorToken = process.env.GHOST_APPROVAL_ANCHOR_TOKEN?.trim();
  const receiptPublicKey = process.env.GHOST_APPROVAL_ANCHOR_RECEIPT_PUBLIC_KEY?.replace(/\\n/g, '\n');
  const receiptKeyId = process.env.GHOST_APPROVAL_ANCHOR_RECEIPT_KEY_ID?.trim();
  if (!databaseUrl || !anchorUrl || !anchorToken || !receiptPublicKey || !receiptKeyId) {
    throw new Error('approval database, anchor URL/token, and pinned receipt public key/key ID are required');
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
    if (!verifyAuditAnchorReceipt(receipt, receiptPublicKey, receiptKeyId)) {
      throw new Error('audit_anchor_receipt_signature_invalid');
    }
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
