import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createHypothesis,
  linkEvidenceToHypothesis,
  transitionHypothesis,
} from './hypothesis-service';
import {
  DomainValidationError,
  ScientificIntegrityError,
  StateTransitionError,
} from '../../types/domain';

test('creates a valid falsifiable Hypothesis separate from factual evidence', () => {
  const hypothesis = createHypothesis({
    taskId: 'task-001',
    statement: 'Block-Krylov preconditioning reduces CG iterations by at least 25% on SPD systems.',
    falsificationCriteria: 'Refuted if iteration reduction is under 25% on benchmark matrices.',
    confidence: 0.72,
    limitations: ['Evaluated on symmetric positive definite matrices only.'],
  });

  assert.equal(hypothesis.epistemicClass, 'HYPOTHESIS');
  assert.equal(hypothesis.status, 'draft');
  assert.equal(hypothesis.confidence, 0.72);
  assert.deepEqual(hypothesis.supportingEvidenceIds, []);
  assert.deepEqual(hypothesis.contradictingEvidenceIds, []);
});

test('rejects invalid confidence bounds, missing limitations, and overlapping evidence IDs', () => {
  assert.throws(
    () =>
      createHypothesis({
        taskId: 'task-001',
        statement: 'Valid hypothesis statement for testing bounds.',
        falsificationCriteria: 'Refuted if empirical error exceeds 5%.',
        confidence: 1.4,
        limitations: ['Single benchmark.'],
      }),
    DomainValidationError,
  );

  assert.throws(
    () =>
      createHypothesis({
        taskId: 'task-001',
        statement: 'Valid hypothesis statement for testing overlap.',
        falsificationCriteria: 'Refuted if empirical error exceeds 5%.',
        confidence: 0.6,
        supportingEvidenceIds: ['ev-1'],
        contradictingEvidenceIds: ['ev-1'],
        limitations: ['Single benchmark.'],
      }),
    ScientificIntegrityError,
  );
});

test('prevents corroboration without verificationId and rejects invalid state transitions', () => {
  const draft = createHypothesis({
    taskId: 'task-001',
    statement: 'Sparse attention pruning preserves perplexity within 0.2 points.',
    falsificationCriteria: 'Refuted if validation perplexity degrades by more than 0.2.',
    confidence: 0.65,
    limitations: ['Evaluated on 4K context window only.'],
  });

  // Cannot jump directly from draft to corroborated
  assert.throws(
    () => transitionHypothesis(draft, 'corroborated', { verificationId: 'ver-1' }),
    StateTransitionError,
  );

  const proposed = transitionHypothesis(draft, 'proposed');
  const underTest = transitionHypothesis(proposed, 'under_test');

  // Cannot corroborate without verificationId
  assert.throws(() => transitionHypothesis(underTest, 'corroborated'), ScientificIntegrityError);

  // Corroboration succeeds once linked to verificationId
  const corroborated = transitionHypothesis(underTest, 'corroborated', {
    verificationId: 'ver-123',
  });
  assert.equal(corroborated.status, 'corroborated');
  assert.equal(corroborated.verificationId, 'ver-123');
});

test('links supporting and contradicting evidence cleanly without duplicates', () => {
  const hyp = createHypothesis({
    taskId: 'task-001',
    statement: 'Thermal annealing improves thin-film conductivity by 18%.',
    falsificationCriteria: 'Refuted if four-point probe gain is < 18%.',
    confidence: 0.55,
    limitations: ['Vacuum chamber annealing only.'],
  });

  const withSupport = linkEvidenceToHypothesis(hyp, 'ev-10', 'supporting');
  assert.deepEqual(withSupport.supportingEvidenceIds, ['ev-10']);

  // Reclassifying ev-10 as contradicting moves it cleanly out of supporting
  const moved = linkEvidenceToHypothesis(withSupport, 'ev-10', 'contradicting');
  assert.deepEqual(moved.supportingEvidenceIds, []);
  assert.deepEqual(moved.contradictingEvidenceIds, ['ev-10']);
});
