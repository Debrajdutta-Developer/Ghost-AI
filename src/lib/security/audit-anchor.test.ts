import test from 'node:test';
import { generateKeyPairSync, sign } from 'node:crypto';
import assert from 'node:assert/strict';
import { publishAuditChainHead, readVerifiedAuditChainContext, readVerifiedAuditChainHead, verifyAuditAnchorReceipt } from './audit-anchor.ts';
import { hashApprovalAuditEvent } from './human-approval.ts';

const head = { sequence: 7, headHash: 'a'.repeat(64) };

test('verifies the complete persisted chain before returning its head', async () => {
  const event = {
    id: '22222222-2222-4222-8222-222222222222',
    occurredAt: '2026-11-30T12:00:00.000Z',
    requestId: '11111111-1111-4111-8111-111111111111',
    tenantId: 'tenant-a',
    actorSubject: 'requester-1',
    eventType: 'requested' as const,
    requestVersion: 1,
    payloadHash: 'a'.repeat(64),
    previousHash: 'GENESIS',
  };
  const row = {
    sequence: '7',
    event_id: event.id,
    occurred_at: new Date(event.occurredAt),
    request_id: event.requestId,
    tenant_id: event.tenantId,
    actor_subject: event.actorSubject,
    event_type: event.eventType,
    request_version: event.requestVersion,
    payload_hash: event.payloadHash,
    previous_hash: event.previousHash,
    event_hash: hashApprovalAuditEvent(event),
  };
  const pool = { async query() { return { rows: [row] }; } };
  assert.deepEqual(await readVerifiedAuditChainContext(pool as never), {
    head: { sequence: 7, headHash: row.event_hash },
    previous: { sequence: 0, headHash: 'GENESIS' },
  });
  assert.deepEqual(await readVerifiedAuditChainHead(pool as never), {
    sequence: 7,
    headHash: row.event_hash,
  });
});

test('refuses to anchor a tampered or broken audit chain', async () => {
  const pool = {
    async query() {
      return { rows: [{
        sequence: '8',
        event_id: '22222222-2222-4222-8222-222222222222',
        occurred_at: new Date('2026-11-30T12:00:00.000Z'),
        request_id: '11111111-1111-4111-8111-111111111111',
        tenant_id: 'tenant-a',
        actor_subject: 'changed-actor',
        event_type: 'requested',
        request_version: 1,
        payload_hash: 'a'.repeat(64),
        previous_hash: 'GENESIS',
        event_hash: 'b'.repeat(64),
      }] };
    },
  };
  await assert.rejects(readVerifiedAuditChainHead(pool as never), /audit_chain_verification_failed/);
});

test('represents an empty audit log with the genesis marker', async () => {
  const pool = { async query() { return { rows: [] }; } };
  assert.deepEqual(await readVerifiedAuditChainHead(pool as never), { sequence: 0, headHash: 'GENESIS' });
});

test('publishes a chain head and validates the exact acknowledgement', async () => {
  let sent: RequestInit | undefined;
  const receipt = await publishAuditChainHead(head, {
    url: 'https://anchor.example.test/v1/heads',
    token: 'test-anchor-token',
    fetchImpl: async (_input, init) => {
      sent = init;
      return new Response(JSON.stringify({
        accepted: true,
        sequence: head.sequence,
        headHash: head.headHash,
        previousSequence: 6,
        previousHeadHash: 'c'.repeat(64),
        receiptId: 'receipt-123',
        keyId: 'test-anchor-key', signature: 'c2lnbmF0dXJl',
        anchoredAt: '2026-12-01T12:00:00.000Z',
      }), { status: 201 });
    },
  }, { sequence: 6, headHash: 'c'.repeat(64) });
  assert.equal(receipt.sequence, 7);
  assert.equal(receipt.headHash, head.headHash);
  assert.equal(receipt.receiptId, 'receipt-123');
  assert.equal(receipt.previousSequence, 6);
  assert.equal(receipt.previousHeadHash, 'c'.repeat(64));
  assert.equal(receipt.anchoredAt, '2026-12-01T12:00:00.000Z');
  assert.equal(sent?.redirect, 'error');
  assert.equal((sent?.headers as Record<string, string>)['idempotency-key'], `7:${head.headHash}`);
});

test('allows anchoring the empty GENESIS chain', async () => {
  const receipt = await publishAuditChainHead({ sequence: 0, headHash: 'GENESIS' }, {
    url: 'https://anchor.example.test/v1/heads',
    token: 'token',
    fetchImpl: async () => new Response(JSON.stringify({
      accepted: true,
      sequence: 0,
      headHash: 'GENESIS',
      previousSequence: 0,
      previousHeadHash: 'GENESIS',
      receiptId: 'genesis-receipt',
      keyId: 'test-anchor-key', signature: 'c2lnbmF0dXJl',
      anchoredAt: '2026-12-01T12:00:00.000Z',
    }), { status: 201 }),
  }, { sequence: 0, headHash: 'GENESIS' });
  assert.equal(receipt.sequence, 0);
  assert.equal(receipt.headHash, 'GENESIS');
});

test('allows sequence gaps when the predecessor is the prior persisted event', async () => {
  const previous = { sequence: 4, headHash: 'c'.repeat(64) };
  const receipt = await publishAuditChainHead(head, {
    url: 'https://anchor.example.test/v1/heads',
    token: 'token',
    fetchImpl: async () => new Response(JSON.stringify({
      accepted: true,
      sequence: head.sequence,
      headHash: head.headHash,
      previousSequence: previous.sequence,
      previousHeadHash: previous.headHash,
      receiptId: 'gap-safe-receipt',
      keyId: 'test-anchor-key', signature: 'c2lnbmF0dXJl',
      anchoredAt: '2026-12-01T12:00:00.000Z',
    }), { status: 201 }),
  }, previous);
  assert.equal(receipt.previousSequence, 4);
});

test('rejects acknowledgement for a different chain head', async () => {
  await assert.rejects(publishAuditChainHead(head, {
    url: 'https://anchor.example.test/v1/heads',
    token: 'test-anchor-token',
    fetchImpl: async () => new Response(JSON.stringify({
      accepted: true, sequence: 6, headHash: 'b'.repeat(64), previousSequence: 5,
      previousHeadHash: 'c'.repeat(64), receiptId: 'wrong', keyId: 'test-anchor-key', signature: 'c2lnbmF0dXJl', anchoredAt: '2026-12-01T12:00:00.000Z',
    }), { status: 200 }),
  }, { sequence: 6, headHash: 'c'.repeat(64) }), /audit_anchor_ack_mismatch/);
});

test('rejects non-HTTPS URLs and placeholder domains', async () => {
  await assert.rejects(publishAuditChainHead(head, {
    url: 'http://anchor.example.test/heads',
    token: 'token',
    fetchImpl: async () => new Response('{}'),
  }), /audit_anchor_requires_trusted_https_url/);
  await assert.rejects(publishAuditChainHead(head, {
    url: 'https://anchor.example.invalid/heads',
    token: 'token',
    fetchImpl: async () => new Response('{}'),
  }), /audit_anchor_requires_trusted_https_url/);
});

test('rejects oversized, malformed and unsuccessful acknowledgements', async () => {
  const config = (fetchImpl: typeof fetch) => ({
    url: 'https://anchor.example.test/heads', token: 'token', fetchImpl,
  });
  const previous = { sequence: 6, headHash: 'c'.repeat(64) };
  await assert.rejects(publishAuditChainHead(head, config(async () =>
    new Response('x'.repeat(4097), { status: 200 })), previous), /audit_anchor_ack_too_large/);
  await assert.rejects(publishAuditChainHead(head, config(async () =>
    new Response('not-json', { status: 200 })), previous), /audit_anchor_ack_invalid_json/);
  await assert.rejects(publishAuditChainHead(head, config(async () =>
    new Response('unavailable', { status: 503 })), previous), /audit_anchor_http_503/);
});


test('verifies an Ed25519-signed anchor receipt against a pinned key ID', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const receipt = {
    sequence: 7, headHash: 'a'.repeat(64), previousSequence: 4,
    previousHeadHash: 'c'.repeat(64), receiptId: 'signed-receipt',
    anchoredAt: '2026-12-01T12:00:00.000Z', keyId: 'anchor-key-2026', signature: '',
  };
  const payload = JSON.stringify([
    'ghost-approval-chain-head/v1', receipt.sequence, receipt.headHash,
    receipt.previousSequence, receipt.previousHeadHash, receipt.receiptId, receipt.anchoredAt,
  ]);
  receipt.signature = sign(null, Buffer.from(payload, 'utf8'), privateKey).toString('base64');
  const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  assert.equal(verifyAuditAnchorReceipt(receipt, pem, 'anchor-key-2026'), true);
  assert.equal(verifyAuditAnchorReceipt(receipt, pem, 'unexpected-key'), false);
  assert.equal(verifyAuditAnchorReceipt({ ...receipt, headHash: 'b'.repeat(64) }, pem, 'anchor-key-2026'), false);
});
