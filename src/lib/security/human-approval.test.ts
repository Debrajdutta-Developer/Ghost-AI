import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApprovalError,
  HumanApprovalEngine,
  InMemoryApprovalRepository,
  hashApprovalPayload,
  type ApprovalPrincipal,
} from './human-approval';

const now = 1_800_000_000_000;
const requester: ApprovalPrincipal = {
  subject: 'requester-1', tenantId: 'tenant-a', verified: true, active: true,
  expiresAt: now + 60_000, scopes: ['ghost:cybersecurity:read'],
};
const reviewer: ApprovalPrincipal = {
  subject: 'reviewer-1', tenantId: 'tenant-a', verified: true, active: true,
  expiresAt: now + 60_000, scopes: ['ghost:approval:review'],
};

function setup() {
  const repository = new InMemoryApprovalRepository();
  const engine = new HumanApprovalEngine(repository, () => now);
  return { repository, engine };
}

async function makeApproved(engine: HumanApprovalEngine, payload = { reportId: 'R-1' }) {
  const request = await engine.request(requester, {
    action: 'review:release-candidate', justification: 'Independent review required', payload,
  });
  const approved = await engine.decide(reviewer, request.id, 'approve', 'Reviewed and approved');
  return { request, approved, payload };
}

test('creates pending request bound to canonical action and payload hash', async () => {
  const { engine } = setup();
  const request = await engine.request(requester, {
    action: 'review:release-candidate',
    justification: 'Review a candidate release',
    payload: { b: 2, a: 1 },
  });
  assert.equal(request.status, 'pending');
  assert.equal(request.version, 1);
  assert.equal(request.payloadHash, hashApprovalPayload('review:release-candidate', { a: 1, b: 2 }));
});

test('rejects untrusted or expired requester identities', async () => {
  const { engine } = setup();
  await assert.rejects(() => engine.request({ ...requester, verified: false as true }, {
    action: 'x', justification: 'y', payload: {},
  }), ApprovalError);
  await assert.rejects(() => engine.request({ ...requester, expiresAt: Date.now() - 1 }, {
    action: 'x', justification: 'y', payload: {},
  }), ApprovalError);
});

test('requires a distinct reviewer with the dedicated review scope', async () => {
  const { engine } = setup();
  const request = await engine.request(requester, { action: 'x', justification: 'reason', payload: {} });
  await assert.rejects(() => engine.decide(requester, request.id, 'approve', 'ok'),
    (error: unknown) => error instanceof ApprovalError && error.code === 'REVIEW_SCOPE_REQUIRED');
  await assert.rejects(() => engine.decide({
    ...reviewer, subject: requester.subject, scopes: ['ghost:approval:review'],
  }, request.id, 'approve', 'ok'),
    (error: unknown) => error instanceof ApprovalError && error.code === 'SELF_APPROVAL');
});

test('rejects cross-tenant review', async () => {
  const { engine } = setup();
  const request = await engine.request(requester, { action: 'x', justification: 'reason', payload: {} });
  await assert.rejects(() => engine.decide({ ...reviewer, tenantId: 'tenant-b' }, request.id, 'approve', 'ok'),
    (error: unknown) => error instanceof ApprovalError && error.code === 'TENANT_MISMATCH');
});

test('expires pending requests rather than approving late decisions', async () => {
  let clock = now;
  const repository = new InMemoryApprovalRepository();
  const engine = new HumanApprovalEngine(repository, () => clock);
  const request = await engine.request(requester, {
    action: 'x', justification: 'reason', payload: {}, ttlMs: 60_000,
  });
  clock += 60_001;
  await assert.rejects(() => engine.decide(reviewer, request.id, 'approve', 'late'),
    (error: unknown) => error instanceof ApprovalError && error.code === 'REQUEST_EXPIRED');
  assert.equal((await repository.get(request.id))?.status, 'expired');
});

test('rejects payload or action substitution when consuming approval', async () => {
  const { engine } = setup();
  const { request, payload } = await makeApproved(engine);
  await assert.rejects(() => engine.consume(requester, request.id, 'review:other-action', payload),
    (error: unknown) => error instanceof ApprovalError && error.code === 'PAYLOAD_MISMATCH');
  await assert.rejects(() => engine.consume(requester, request.id, 'review:release-candidate', { reportId: 'R-2' }),
    (error: unknown) => error instanceof ApprovalError && error.code === 'PAYLOAD_MISMATCH');
});

test('consumes a matching approval exactly once', async () => {
  const { engine } = setup();
  const { request, payload } = await makeApproved(engine);
  const consumed = await engine.consume(requester, request.id, 'review:release-candidate', payload);
  assert.equal(consumed.status, 'consumed');
  await assert.rejects(() => engine.consume(requester, request.id, 'review:release-candidate', payload),
    (error: unknown) => error instanceof ApprovalError && error.code === 'NOT_APPROVED');
});

test('revokes an approved but unused request', async () => {
  const { engine } = setup();
  const { request } = await makeApproved(engine);
  const revoked = await engine.revoke(reviewer, request.id, 'Approval withdrawn after re-review');
  assert.equal(revoked.status, 'revoked');
  await assert.rejects(() => engine.consume(requester, request.id, 'review:release-candidate', { reportId: 'R-1' }),
    (error: unknown) => error instanceof ApprovalError && error.code === 'NOT_APPROVED');
});

test('records an append-only hash chain and detects tampering', async () => {
  const { engine, repository } = setup();
  const { request, payload } = await makeApproved(engine);
  await engine.consume(requester, request.id, 'review:release-candidate', payload);
  const events = repository.getAuditEvents();
  assert.equal(events.length, 3);
  assert.equal(repository.verifyAuditChain(), true);
  events[1].actorSubject = 'tampered';
  assert.equal(repository.verifyAuditChain(), true, 'returned audit list must be a defensive copy');
  const internal = repository as unknown as { events: Array<{ actorSubject: string }> };
  internal.events[1].actorSubject = 'tampered';
  assert.equal(repository.verifyAuditChain(), false);
});

test('does not trust client-side review flags because only server principal type is accepted', async () => {
  const { engine } = setup();
  const request = await engine.request(requester, { action: 'x', justification: 'reason', payload: {} });
  await assert.rejects(() => engine.decide({
    ...reviewer, scopes: [],
  }, request.id, 'approve', 'spoofed approved=true'),
  (error: unknown) => error instanceof ApprovalError && error.code === 'REVIEW_SCOPE_REQUIRED');
});

test('marks an approved request expired when consumption happens after its deadline', async () => {
  let clock = now;
  const repository = new InMemoryApprovalRepository();
  const engine = new HumanApprovalEngine(repository, () => clock);
  const request = await engine.request(requester, {
    action: 'review:release-candidate',
    justification: 'Short-lived approval',
    payload: { reportId: 'R-exp' },
    ttlMs: 60_000,
  });
  await engine.decide(reviewer, request.id, 'approve', 'Reviewed');
  clock += 60_001;
  await assert.rejects(
    () => engine.consume(requester, request.id, 'review:release-candidate', { reportId: 'R-exp' }),
    (error: unknown) => error instanceof ApprovalError && error.code === 'REQUEST_EXPIRED',
  );
  assert.equal((await repository.get(request.id))?.status, 'expired');
});
