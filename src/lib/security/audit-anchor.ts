import type { Pool } from 'pg';
import { verify as verifySignature, createPublicKey } from 'node:crypto';
import { hashApprovalAuditEvent, type ApprovalAuditEvent } from './human-approval.ts';

export interface AuditChainHead {
  sequence: number;
  headHash: string;
}

export interface AuditAnchorReceipt extends AuditChainHead {
  receiptId: string;
  anchoredAt: string;
  previousSequence: number;
  previousHeadHash: string;
  keyId: string;
  signature: string;
}

export interface AuditAnchorContext {
  head: AuditChainHead;
  previous: AuditChainHead;
}

export interface AuditAnchorConfig {
  url: string;
  token: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const HASH_PATTERN = /^[0-9a-f]{64}$/;
const MAX_ACK_BYTES = 4096;

export async function readVerifiedAuditChainContext(pool: Pick<Pool, 'query'>): Promise<AuditAnchorContext> {
  const result = await pool.query<{
    sequence: string;
    event_id: string;
    occurred_at: Date | string;
    request_id: string;
    tenant_id: string;
    actor_subject: string;
    event_type: ApprovalAuditEvent['eventType'];
    request_version: number;
    payload_hash: string;
    previous_hash: string;
    event_hash: string;
  }>(`
    SELECT sequence_id::text AS sequence, event_id, occurred_at, request_id,
           tenant_id, actor_subject, event_type, request_version, payload_hash,
           previous_hash, event_hash
    FROM ghost_approval_audit_events
    ORDER BY sequence_id ASC
  `);
  let previousHash = 'GENESIS';
  let lastSequence = 0;
  let priorSequence = 0;
  let priorHeadHash = 'GENESIS';
  for (const row of result.rows) {
    const sequence = Number(row.sequence);
    if (!Number.isSafeInteger(sequence) || sequence <= lastSequence || row.previous_hash !== previousHash) {
      throw new Error('audit_chain_verification_failed');
    }
    const expected = hashApprovalAuditEvent({
      id: row.event_id,
      occurredAt: new Date(row.occurred_at).toISOString(),
      requestId: row.request_id,
      tenantId: row.tenant_id,
      actorSubject: row.actor_subject,
      eventType: row.event_type,
      requestVersion: Number(row.request_version),
      payloadHash: row.payload_hash,
      previousHash,
    });
    if (expected !== row.event_hash) throw new Error('audit_chain_verification_failed');
    priorSequence = lastSequence;
    priorHeadHash = previousHash;
    previousHash = row.event_hash;
    lastSequence = sequence;
  }
  const head = lastSequence === 0
    ? { sequence: 0, headHash: 'GENESIS' }
    : { sequence: lastSequence, headHash: previousHash };
  return {
    head,
    previous: { sequence: priorSequence, headHash: priorHeadHash },
  };
}

export async function readVerifiedAuditChainHead(pool: Pick<Pool, 'query'>): Promise<AuditChainHead> {
  return (await readVerifiedAuditChainContext(pool)).head;
}

async function readBoundedBody(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_ACK_BYTES) {
        await reader.cancel();
        throw new Error('audit_anchor_ack_too_large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function validateConfig(config: AuditAnchorConfig): URL {
  let url: URL;
  try {
    url = new URL(config.url);
  } catch {
    throw new Error('audit_anchor_url_invalid');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.hostname.endsWith('.invalid')) {
    throw new Error('audit_anchor_requires_trusted_https_url');
  }
  if (!config.token?.trim() || config.token.length > 4096 || /[\x0d\x0a]/.test(config.token)) {
    throw new Error('audit_anchor_token_required');
  }
  return url;
}

export async function publishAuditChainHead(
  head: AuditChainHead,
  config: AuditAnchorConfig,
  previous: AuditChainHead = { sequence: Math.max(0, head.sequence - 1), headHash: head.sequence === 0 ? 'GENESIS' : '' },
): Promise<AuditAnchorReceipt> {
  const url = validateConfig(config);
  if (!Number.isSafeInteger(head.sequence) || head.sequence < 0 ||
      (head.sequence === 0 ? head.headHash !== 'GENESIS' : !HASH_PATTERN.test(head.headHash))) {
    throw new Error('invalid_audit_chain_head');
  }
  const fetchImpl = config.fetchImpl ?? fetch;
  // PostgreSQL sequence values may contain gaps after rolled-back transactions.
  // Continuity is defined by the previous persisted event, not arithmetic adjacency.
  const invalidPrevious = !Number.isSafeInteger(previous.sequence) || previous.sequence < 0 ||
    (head.sequence === 0
      ? previous.sequence !== 0 || previous.headHash !== 'GENESIS'
      : previous.sequence >= head.sequence ||
        (previous.sequence === 0 ? previous.headHash !== 'GENESIS' : !HASH_PATTERN.test(previous.headHash)));
  if (invalidPrevious) {
    throw new Error('invalid_audit_chain_previous_head');
  }
  const body = {
    schema: 'ghost-approval-chain-head/v1',
    sequence: head.sequence,
    headHash: head.headHash,
    previousSequence: previous.sequence,
    previousHeadHash: previous.headHash,
    anchoredAt: new Date().toISOString(),
    idempotencyKey: `${head.sequence}:${head.headHash}`,
  };
  const response = await fetchImpl(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(config.timeoutMs ?? 5000),
    headers: {
      authorization: `Bearer ${config.token}`,
      'content-type': 'application/json',
      'idempotency-key': body.idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok || response.status < 200 || response.status >= 300) {
    throw new Error(`audit_anchor_http_${response.status}`);
  }
  const acknowledgement = await readBoundedBody(response);
  let parsed: unknown;
  try {
    parsed = JSON.parse(acknowledgement);
  } catch {
    throw new Error('audit_anchor_ack_invalid_json');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('audit_anchor_ack_invalid');
  const ack = parsed as Record<string, unknown>;
  if (
    ack.accepted !== true ||
    ack.sequence !== head.sequence ||
    ack.headHash !== head.headHash ||
    typeof ack.receiptId !== 'string' ||
    !ack.receiptId.trim() ||
    ack.receiptId.length > 256 ||
    ack.previousSequence !== previous.sequence ||
    ack.previousHeadHash !== previous.headHash ||
    typeof ack.anchoredAt !== 'string' ||
    !Number.isFinite(Date.parse(ack.anchoredAt)) ||
    new Date(ack.anchoredAt).toISOString() !== ack.anchoredAt ||
    typeof ack.keyId !== 'string' || !/^[a-zA-Z0-9._:-]{1,128}$/.test(ack.keyId) ||
    typeof ack.signature !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(ack.signature) || ack.signature.length > 1024
  ) throw new Error('audit_anchor_ack_mismatch');
  return {
    sequence: head.sequence,
    headHash: head.headHash,
    receiptId: ack.receiptId,
    anchoredAt: new Date(ack.anchoredAt).toISOString(),
    previousSequence: previous.sequence,
    previousHeadHash: previous.headHash,
    keyId: ack.keyId,
    signature: ack.signature,
  };
}

/** Verifies an Ed25519-signed receipt using an independently pinned public key. */
export function verifyAuditAnchorReceipt(
  receipt: AuditAnchorReceipt,
  publicKeyPem: string,
  expectedKeyId: string,
): boolean {
  if (!publicKeyPem.trim() || !expectedKeyId.trim() || receipt.keyId !== expectedKeyId) return false;
  try {
    const publicKey = createPublicKey(publicKeyPem);
    if (publicKey.asymmetricKeyType !== 'ed25519') return false;
    const signedPayload = JSON.stringify([
      'ghost-approval-chain-head/v1', receipt.sequence, receipt.headHash,
      receipt.previousSequence, receipt.previousHeadHash, receipt.receiptId, receipt.anchoredAt,
    ]);
    return verifySignature(null, Buffer.from(signedPayload, 'utf8'), publicKey, Buffer.from(receipt.signature, 'base64'));
  } catch {
    return false;
  }
}
