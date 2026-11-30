import type { Pool } from 'pg';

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

export async function readAuditChainHead(pool: Pick<Pool, 'query'>): Promise<AuditChainHead> {
  const result = await pool.query<{ sequence: string; event_hash: string }>(
    'SELECT sequence_id::text AS sequence, event_hash FROM ghost_approval_audit_events ORDER BY sequence_id DESC LIMIT 1',
  );
  if (!result.rows[0]) return { sequence: 0, headHash: 'GENESIS' };
  const sequence = Number(result.rows[0].sequence);
  const headHash = result.rows[0].event_hash;
  if (!Number.isSafeInteger(sequence) || sequence < 1 || !HASH_PATTERN.test(headHash)) {
    throw new Error('invalid_audit_chain_head');
  }
  return { sequence, headHash };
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
  if (!config.token?.trim() || config.token.length > 4096 || /[\\r\\n]/.test(config.token)) {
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
