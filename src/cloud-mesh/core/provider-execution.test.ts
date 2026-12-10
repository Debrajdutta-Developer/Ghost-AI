import test from 'node:test';
import assert from 'node:assert/strict';
import { executeCapability } from './provider-execution';
import { InMemoryIdempotencyLedger } from './idempotency-ledger';
import type { CapabilityDescriptor, IdempotencyClaim, ProviderGrant } from './types';

const capability: CapabilityDescriptor = {
  id: 'github.repository.read',
  version: 1,
  providerId: 'github',
  operation: 'read',
  risk: 'low',
  requiredScopes: ['repo:read'],
  requiresApproval: false,
  description: 'Read a repository',
  validateInput: (value) => Boolean(value && typeof value === 'object' && 'repository' in value),
};
const grant: ProviderGrant = {
  userId: 'user-1', providerId: 'github', scopes: ['repo:read'], connected: true,
};
const idempotency: IdempotencyClaim = {
  userId: 'user-1', providerId: 'github', capabilityId: capability.id,
  key: 'request-0000000001', requestHash: 'sha256:request',
};
const makeInput = (overrides: Record<string, unknown> = {}) => {
  const events: string[] = [];
  const input = {
    userId: 'user-1', capability, grants: [grant], approvalGranted: false,
    payload: { repository: 'owner/repo' }, idempotency,
    adapter: {
      providerId: 'github' as const,
      execute: async () => { events.push('execute'); return { repository: 'owner/repo' }; },
      verify: async () => { events.push('verify'); return true; },
    },
    ledger: new InMemoryIdempotencyLedger(),
    audit: { record: async ({ phase }: { phase: string }) => { events.push('audit:' + phase); } },
    ...overrides,
  };
  return { input, events };
};

test('validates scope and input before any provider execution', async () => {
  const { input, events } = makeInput({ grants: [] });
  const result = await executeCapability(input);
  assert.deepEqual(result, { status: 'blocked', code: 'capability_not_authorized' });
  assert.deepEqual(events, []);
});

test('executes, verifies, audits and records a successful result', async () => {
  const { input, events } = makeInput();
  const result = await executeCapability(input);
  assert.equal(result.status, 'succeeded');
  assert.deepEqual(events, ['audit:started', 'execute', 'verify', 'audit:succeeded']);
  const replay = await executeCapability(input);
  assert.deepEqual(replay, { status: 'succeeded', result: { repository: 'owner/repo' }, replayed: true });
});

test('requires explicit approval for write capabilities', async () => {
  const writeCapability = { ...capability, operation: 'write' as const };
  const { input, events } = makeInput({ capability: writeCapability,
    idempotency: { ...idempotency, capabilityId: writeCapability.id } });
  const result = await executeCapability(input);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(events, []);
});

test('does not report success when provider verification fails', async () => {
  const { input } = makeInput({
    adapter: { providerId: 'github' as const, execute: async () => ({ ok: true }), verify: async () => false },
  });
  const result = await executeCapability(input);
  assert.deepEqual(result, { status: 'blocked', code: 'provider_verification_failed' });
});

test('does not retry a provider write when final audit persistence fails', async () => {
  let calls = 0;
  const { input } = makeInput({
    adapter: { providerId: 'github' as const, execute: async () => { calls += 1; return { ok: true }; }, verify: async () => true },
    audit: { record: async ({ phase }: { phase: string }) => { if (phase === 'succeeded') throw new Error('db unavailable'); } },
  });
  const result = await executeCapability(input);
  assert.deepEqual(result, { status: 'pending', code: 'audit_recording_failed' });
  assert.equal(calls, 1);
  const retry = await executeCapability(input);
  assert.deepEqual(retry, { status: 'blocked', code: 'execution_already_in_progress' });
  assert.equal(calls, 1);
});
