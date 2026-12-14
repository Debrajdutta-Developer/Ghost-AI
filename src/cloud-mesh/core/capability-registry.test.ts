import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertCapabilityAuthorized,
  assertCapabilityInput,
  CapabilityRegistry,
  CapabilityRegistryError,
} from './capability-registry';
import type { CapabilityDescriptor, ProviderGrant } from './types';

const capability: CapabilityDescriptor = {
  id: 'github.repository.create-branch',
  version: 1,
  providerId: 'github',
  operation: 'write',
  risk: 'medium',
  requiredScopes: ['contents:write'],
  requiresApproval: true,
  description: 'Create a feature branch in a user-selected repository.',
  validateInput: (input) => Boolean(input && typeof input === 'object' && 'repository' in input),
};

const grant: ProviderGrant = {
  userId: 'user-001',
  providerId: 'github',
  scopes: ['contents:write'],
  connected: true,
};

test('registers and resolves a versioned capability', () => {
  const registry = new CapabilityRegistry();
  registry.register(capability);
  assert.equal(registry.resolve(capability.id, 1).providerId, 'github');
  assert.throws(() => registry.resolve('github.unknown', 1), CapabilityRegistryError);
  assert.throws(() => registry.register(capability), CapabilityRegistryError);
});

test('requires a connected user grant, required scopes, and explicit write approval', () => {
  assert.throws(
    () => assertCapabilityAuthorized({ userId: 'user-001', capability, grants: [grant], approvalGranted: false }),
    /Explicit user approval/,
  );
  assert.doesNotThrow(
    () => assertCapabilityAuthorized({ userId: 'user-001', capability, grants: [grant], approvalGranted: true }),
  );
  assert.throws(
    () => assertCapabilityAuthorized({ userId: 'other-user', capability, grants: [grant], approvalGranted: true }),
    /not connected/,
  );
});

test('validates capability input before execution', () => {
  assert.doesNotThrow(() => assertCapabilityInput(capability, { repository: 'owner/repo' }));
  assert.throws(() => assertCapabilityInput(capability, { repo: 'owner/repo' }), CapabilityRegistryError);
});

test('rejects expired and malformed provider grant expiry timestamps', () => {
  assert.throws(
    () => assertCapabilityAuthorized({
      userId: 'user-001',
      capability,
      grants: [{ ...grant, expiresAt: 'not-a-date' }],
      approvalGranted: true,
      now: '2026-12-10T00:00:00.000Z',
    }),
    /expired or has an invalid expiry/,
  );
});
