import test from 'node:test';
import assert from 'node:assert/strict';
import { createEvidence } from './evidence-service';
import { DomainValidationError, ScientificIntegrityError } from '../../types/domain';

test('creates valid supporting and contradicting Evidence records with provenance', () => {
  const supporting = createEvidence({
    taskId: 'task-001',
    hypothesisId: 'hyp-001',
    source: 'Calorimetry Rig #4 Run 2026-11-20',
    claim: 'Activation barrier dropped by 14.2 kJ/mol across 12 repeated trials.',
    reliability: 'high',
    relationship: 'supporting',
    limitations: ['Measured in dry nitrogen atmosphere only.'],
  });

  assert.equal(supporting.epistemicClass, 'FACT');
  assert.equal(supporting.relationship, 'supporting');
  assert.equal(supporting.reliability, 'high');

  const contradicting = createEvidence({
    taskId: 'task-001',
    hypothesisId: 'hyp-001',
    source: 'Independent Replication Lab B #REP-91',
    claim: 'Activation barrier showed no statistically significant shift under ambient humidity.',
    reliability: 'high',
    relationship: 'contradicting',
    limitations: ['Tested at 45% relative humidity.'],
  });

  assert.equal(contradicting.relationship, 'contradicting');
});

test('requires hypothesisId when relationship is supporting or contradicting', () => {
  assert.throws(
    () =>
      createEvidence({
        taskId: 'task-001',
        source: 'Peer-reviewed Benchmark Dataset v2',
        claim: 'Measured error reduction of 12% on synthetic split.',
        reliability: 'moderate',
        relationship: 'supporting',
        limitations: ['Synthetic split only.'],
      }),
    ScientificIntegrityError,
  );
});

test('allows neutral baseline evidence without hypothesisId and rejects missing provenance', () => {
  const neutral = createEvidence({
    taskId: 'task-001',
    source: 'NIST Reference Standard 2026',
    claim: 'Baseline thermal conductivity of reference sample is 1.38 W/mK.',
    reliability: 'high',
    relationship: 'neutral',
    limitations: ['Measured at 298 K standard pressure.'],
  });

  assert.equal(neutral.relationship, 'neutral');
  assert.equal(neutral.hypothesisId, undefined);

  assert.throws(
    () =>
      createEvidence({
        taskId: 'task-001',
        source: '',
        claim: 'Missing source should be rejected immediately.',
        reliability: 'low',
        relationship: 'neutral',
        limitations: ['Unverified source.'],
      }),
    DomainValidationError,
  );
});
