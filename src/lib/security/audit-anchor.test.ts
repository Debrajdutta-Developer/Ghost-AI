import test from 'node:test';
import assert from 'node:assert/strict';
import { publishAuditChainHead, readAuditChainHead } from './audit-anchor.ts';

const head = { sequence: 7, headHash: 'a'.repeat(64) };

test('reads the latest persisted sequence and hash', async () => {
  const pool = {
    async query() {
      return { rows: [{ sequence: '7', event_hash: head.headHash }] };
    },
  };
  assert.deepEqual(await readAuditChainHead(pool as never), head);
});

test('represents an empty audit log with the genesis marker', async () => {
  const pool = { async query() { return { rows: [] }; } };
  assert.deepEqual(await readAuditChainHead(pool as never), { sequence: 0, headHash: 'GENESIS' });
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
        receiptId: 'receipt-123',
      }), { status: 201 });
    },
  });
  assert.equal(receipt.sequence, 7);
  assert.equal(receipt.headHash, head.headHash);
  assert.equal(receipt.receiptId, 'receipt-123');
  assert.equal(sent?.redirect, 'error');
  assert.equal((sent?.headers as Record<string, string>)['idempotency-key'], `7:${head.headHash}`);
});

test('rejects acknowledgement for a different chain head', async () => {
  await assert.rejects(publishAuditChainHead(head, {
    url: 'https://anchor.example.test/v1/heads',
    token: 'test-anchor-token',
    fetchImpl: async () => new Response(JSON.stringify({
      accepted: true, sequence: 6, headHash: 'b'.repeat(64), receiptId: 'wrong',
    }), { status: 200 }),
  }), /audit_anchor_ack_mismatch/);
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
  await assert.rejects(publishAuditChainHead(head, config(async () =>
    new Response('x'.repeat(4097), { status: 200 }))), /audit_anchor_ack_too_large/);
  await assert.rejects(publishAuditChainHead(head, config(async () =>
    new Response('not-json', { status: 200 }))), /audit_anchor_ack_invalid_json/);
  await assert.rejects(publishAuditChainHead(head, config(async () =>
    new Response('unavailable', { status: 503 }))), /audit_anchor_http_503/);
});
