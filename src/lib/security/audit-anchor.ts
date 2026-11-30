import type { Pool } from 'pg';
import { hashApprovalAuditEvent, type ApprovalAuditEvent } from './human-approval.ts';

export interface AuditChainHead {
  sequence: number;
  headHash: string;
}

export interface AuditAnchorReceipt extends AuditChainHead {
  receiptId: string;
  anchoredAt: string;
}

export interface AuditAnchorConfig {
  url: string;
  token: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const HASH_PATTERN = /^[0-9a-f]{64}$/;
const MAX_ACK_BYTES = 4096;

export async function readVerifiedAuditChainHead(pool: Pick<Pool, 'query'>): Promise<AuditChainHead> {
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
    previousHash = row.event_hash;
    lastSequence = sequence;
  }
  return lastSequence === 0
    ? { sequence: 0, headHash: 'GENESIS' }
    : { sequence: lastSequence, headHash: previousHash };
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
  if (!config.token?.trim() || config.token.length > 4096 || /[\\x0d\\x0a]/.test(config.token)) {
    throw new Error('audit_anchor_token_required');
  }
  return url;
}

export async function publishAuditChainHead(
  head: AuditChainHead,
  config: AuditAnchorConfig,
): Promise<AuditAnchorReceipt> {
  const url = validateConfig(config);
  if (!Number.isSafeInteger(head.sequence) || head.sequence < 0 ||
      (head.sequence === 0 ? head.headHash !== 'GENESIS' : !HASH_PATTERN.test(head.headHash))) {
    throw new Error('invalid_audit_chain_head');
  }
  const fetchImpl = config.fetchImpl ?? fetch;
  const body = {
    schema: 'ghost-approval-chain-head/v1',
    sequence: head.sequence,
    headHash: head.headHash,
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
    ack.receiptId.length > 256
  ) throw new Error('audit_anchor_ack_mismatch');
  return {
    sequence: head.sequence,
    headHash: head.headHash,
    receiptId: ack.receiptId,
    anchoredAt: body.anchoredAt,
  };
}
