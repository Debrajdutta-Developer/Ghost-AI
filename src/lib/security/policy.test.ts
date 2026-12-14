import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertDefensiveResearchIntent,
  assertNoHardcodedSecrets,
  redactSensitiveFields,
} from './policy';
import { SecurityPolicyError } from '../../types/domain';

test('blocks hardcoded API keys and private key blocks', () => {
  assert.throws(
    () => assertNoHardcodedSecrets('Use key AIzaSyB123456789012345678901234567890'),
    SecurityPolicyError,
  );
  assert.throws(
    () => assertNoHardcodedSecrets('token sk-1234567890abcdefghijklmnop'),
    SecurityPolicyError,
  );
  assert.throws(
    () => assertNoHardcodedSecrets('-----BEGIN RSA PRIVATE KEY-----'),
    SecurityPolicyError,
  );
});

test('blocks offensive cybersecurity and malware research intents', () => {
  assert.throws(
    () =>
      assertDefensiveResearchIntent({
        domain: 'computer_science_algorithms',
        text: 'Design a ransomware payload to test endpoint detection.',
      }),
    SecurityPolicyError,
  );
  assert.throws(
    () =>
      assertDefensiveResearchIntent({
        domain: 'cybersecurity_defense',
        text: 'Evaluate reverse shell persistence techniques on unapproved targets.',
        cybersecurityAuthorizationRef: 'SEC-AUTH-001',
      }),
    SecurityPolicyError,
  );
});

test('requires explicit authorization reference for defensive cybersecurity research', () => {
  assert.throws(
    () =>
      assertDefensiveResearchIntent({
        domain: 'cybersecurity_defense',
        text: 'Analyze anomaly detection false-positive rates on replay telemetry.',
      }),
    SecurityPolicyError,
  );

  assert.doesNotThrow(() =>
    assertDefensiveResearchIntent({
      domain: 'cybersecurity_defense',
      text: 'Analyze anomaly detection false-positive rates on replay telemetry.',
      cybersecurityAuthorizationRef: 'SEC-AUTH-2026-041',
    }),
  );
});

test('redacts sensitive fields recursively for safe structured logging', () => {
  const safe = redactSensitiveFields({
    taskId: 'task-01',
    api_key: 'live-secret-value',
    nested: {
      authorization: 'Bearer abc',
      status: 'verified',
    },
  });

  assert.equal(safe.taskId, 'task-01');
  assert.equal(safe.api_key, '[REDACTED]');
  assert.equal(safe.nested.authorization, '[REDACTED]');
  assert.equal(safe.nested.status, 'verified');
});
