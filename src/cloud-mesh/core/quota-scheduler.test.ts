import test from 'node:test';
import assert from 'node:assert/strict';
import { selectProviderCandidate } from './quota-scheduler';
import type { ProviderCandidate } from './types';

const candidates: ProviderCandidate[] = [
  {
    providerId: 'cloudflare',
    supportsCapability: true,
    authorized: true,
    quota: { providerId: 'cloudflare', state: 'unavailable', observedAt: '2026-12-10T00:00:00.000Z' },
    priority: 1,
  },
  {
    providerId: 'github',
    supportsCapability: true,
    authorized: true,
    quota: { providerId: 'github', state: 'available', remaining: 100, observedAt: '2026-12-10T00:00:00.000Z' },
    priority: 2,
  },
];

test('selects an available authorized provider when no preference is set', () => {
  const result = selectProviderCandidate(candidates, {
    allowFallback: true,
    dataTransferApproved: true,
    allowUnknownQuota: false,
  });
  assert.deepEqual(result, {
    selected: true,
    providerId: 'github',
    reason: 'Selected the preferred or highest-priority eligible provider.',
  });
});

test('does not silently fall back across providers without data-transfer approval', () => {
  const result = selectProviderCandidate(candidates, {
    preferredProviderId: 'cloudflare',
    allowFallback: true,
    dataTransferApproved: false,
    allowUnknownQuota: false,
  });
  assert.equal(result.selected, false);
  if (!result.selected) assert.match(result.reason, /without user approval/);
});

test('requires explicit acceptance when the only provider quota is unknown', () => {
  const unknown: ProviderCandidate = {
    providerId: 'google-drive',
    supportsCapability: true,
    authorized: true,
    quota: { providerId: 'google-drive', state: 'unknown', observedAt: '2026-12-10T00:00:00.000Z' },
    priority: 1,
  };
  assert.equal(selectProviderCandidate([unknown], {
    allowFallback: false,
    dataTransferApproved: false,
    allowUnknownQuota: false,
  }).selected, false);
  assert.equal(selectProviderCandidate([unknown], {
    allowFallback: false,
    dataTransferApproved: false,
    allowUnknownQuota: true,
  }).selected, true);
});
