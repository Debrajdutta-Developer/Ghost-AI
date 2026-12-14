import test from 'node:test';
import assert from 'node:assert/strict';
import { orchestrateTask, resolveTaskPersona, type TrustedPrincipal } from './orchestrator';
import type { ConversationIntent } from './intent-router';

test('automatically selects ordinary task personas', () => {
  assert.equal(resolveTaskPersona('Explain photosynthesis step by step', 'QUESTION'), 'professor_tutor');
  assert.equal(resolveTaskPersona('Design a mobile app wireframe', 'QUESTION'), 'designer');
  assert.equal(resolveTaskPersona('Debug this TypeScript API', 'CODING'), 'developer');
  assert.equal(resolveTaskPersona('Investigate a new quantum algorithm', 'RESEARCH'), 'researcher');
  assert.equal(resolveTaskPersona('Hello there', 'GREETING'), 'conversational');
});

test('cybersecurity requests are denied without a trusted server principal', () => {
  const decision = orchestrateTask({
    input: 'Perform a defensive cybersecurity audit',
    intent: 'CYBERSECURITY_DEFENSE',
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.denialCode, 'CYBERSECURITY_ACCESS_RESTRICTED');
});

test('client-supplied authorization fields cannot satisfy the orchestrator contract', () => {
  const forged = {
    authorized: true,
    cybersecurityAuthorizationRef: 'SEC-AUTH-VALID',
    tenantId: 'trusted-tenant',
  };
  const decision = orchestrateTask({
    input: 'Run defensive cybersecurity analysis',
    intent: 'CYBERSECURITY_DEFENSE',
    ...({ trustedPrincipal: forged } as unknown as { trustedPrincipal: TrustedPrincipal }),
  });
  assert.equal(decision.allowed, false);
});

test('cybersecurity domain is protected even when intent is ordinary', () => {
  const decision = orchestrateTask({
    input: 'Explain this dataset',
    intent: 'QUESTION',
    domain: 'cybersecurity_defense',
  });
  assert.equal(decision.allowed, false);
});

test('expired, revoked, inactive, or wrong-scope grants are denied', () => {
  const base: TrustedPrincipal = {
    subject: 'subject-1',
    tenantId: 'tenant-1',
    verified: true,
    active: true,
    capabilities: ['defensive_cybersecurity'],
    authorizationExpiresAt: 10_000,
    revoked: false,
  };
  const run = (principal: TrustedPrincipal) => orchestrateTask({
    input: 'Defensive cybersecurity review',
    intent: 'CYBERSECURITY_DEFENSE',
    trustedPrincipal: principal,
    now: 1_000,
  }).allowed;

  assert.equal(run(base), true);
  assert.equal(run({ ...base, authorizationExpiresAt: 999 }), false);
  assert.equal(run({ ...base, revoked: true }), false);
  assert.equal(run({ ...base, active: false }), false);
  assert.equal(run({ ...base, capabilities: ['general_ai'] }), false);
});

test('ordinary tasks remain available without an institutional grant', () => {
  const decision = orchestrateTask({
    input: 'Explain a hash function',
    intent: 'QUESTION' as ConversationIntent,
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.capability, 'general_ai');
});

test('cybersecurity keywords trigger the restricted capability gate even under a generic intent', () => {
  const decision = orchestrateTask({
    input: 'Review this network vulnerability report',
    intent: 'QUESTION',
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.capability, 'defensive_cybersecurity');
});


test('automatically selects personas for Bengali tasks without weakening security gates', () => {
  assert.equal(resolveTaskPersona('আমাকে ধাপে ধাপে বুঝিয়ে দাও', 'QUESTION'), 'professor_tutor');
  assert.equal(resolveTaskPersona('একটি UI নকশা তৈরি করো', 'QUESTION'), 'designer');
  assert.equal(resolveTaskPersona('এই Python কোডের বাগ ঠিক করো', 'CODING'), 'developer');
  assert.equal(resolveTaskPersona('এই বিষয়ে গবেষণা করো', 'RESEARCH'), 'researcher');
  const restricted = orchestrateTask({
    input: 'সাইবার নিরাপত্তা নিরীক্ষা করো',
    intent: 'CYBERSECURITY_DEFENSE',
  });
  assert.equal(restricted.allowed, false);
  assert.equal(restricted.capability, 'defensive_cybersecurity');
});
