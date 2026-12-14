import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptDiscoveryFromVerification,
  evaluateHypothesisVerification,
  transitionVerification,
} from './verification-service';
import { createResearchTask } from '../research/task-service';
import { createHypothesis, transitionHypothesis } from '../hypotheses/hypothesis-service';
import { createEvidence } from '../evidence/evidence-service';
import { createExperiment, transitionExperiment } from '../experiments/experiment-service';
import { ScientificIntegrityError, StateTransitionError } from '../../types/domain';

function buildFixture() {
  const task = createResearchTask({
    id: 'task-ver-001',
    title: 'Cache-Oblivious Transpose Verification',
    question: 'Does recursive block transpose reduce L1 misses by at least 30%?',
    domain: 'computer_science_algorithms',
    createdBy: 'Dr. H. Sato',
  });

  let hypothesis = createHypothesis({
    id: 'hyp-ver-001',
    taskId: task.id,
    statement: 'Recursive 32-element base-case transpose cuts L1 misses by >= 35%.',
    falsificationCriteria: 'Refuted if L1 miss reduction < 35%.',
    confidence: 0.85,
    supportingEvidenceIds: ['ev-ver-001'],
    limitations: ['Evaluated on single-core simulator only.'],
  });
  hypothesis = transitionHypothesis(hypothesis, 'proposed');
  hypothesis = transitionHypothesis(hypothesis, 'under_test');

  const evidence = createEvidence({
    id: 'ev-ver-001',
    taskId: task.id,
    hypothesisId: hypothesis.id,
    source: 'CacheSim Trace #101',
    claim: 'Measured 41.4% L1 cache miss reduction at N = 4096.',
    reliability: 'high',
    relationship: 'supporting',
    limitations: ['32KB 8-way L1 cache model.'],
  });

  const exp1 = transitionExperiment(
    transitionExperiment(
      createExperiment({
        id: 'exp-ver-001',
        taskId: task.id,
        hypothesisId: hypothesis.id,
        objective: 'Replication 1 at N = 4096',
        methodology: 'Run deterministic transpose trace on N=4096 matrix.',
        inputs: { n: 4096 },
        expectedResult: 'Miss reduction >= 35%.',
        reproducibility: {
          deterministic: true,
          seed: 1,
          environment: 'sandbox-linux',
          codeRevision: 'abc123',
          replicationCount: 1,
        },
        limitations: ['Single-core simulation.'],
      }),
      'running',
    ),
    'succeeded',
    { actualResult: '41.4% L1 miss reduction.' },
  );

  const exp2 = transitionExperiment(
    transitionExperiment(
      createExperiment({
        id: 'exp-ver-002',
        taskId: task.id,
        hypothesisId: hypothesis.id,
        objective: 'Replication 2 at N = 8192',
        methodology: 'Run deterministic transpose trace on N=8192 matrix.',
        inputs: { n: 8192 },
        expectedResult: 'Miss reduction >= 35%.',
        reproducibility: {
          deterministic: true,
          seed: 2,
          environment: 'sandbox-linux',
          codeRevision: 'abc123',
          replicationCount: 1,
        },
        limitations: ['Single-core simulation.'],
      }),
      'running',
    ),
    'succeeded',
    { actualResult: '43.1% L1 miss reduction.' },
  );

  return { task, hypothesis, evidence, exp1, exp2 };
}

test('verifies reproducible hypothesis and promotes DiscoveryClaim only after corroboration', () => {
  const { task, hypothesis, evidence, exp1, exp2 } = buildFixture();

  const verification = evaluateHypothesisVerification({
    task,
    hypothesis,
    evidenceList: [evidence],
    experiments: [exp1, exp2],
    verifier: 'GHOST Verification Engine',
    minReplications: 2,
  });

  assert.equal(verification.status, 'verified');
  assert.equal(verification.reproducible, true);
  assert.equal(verification.replicationCount, 2);

  // Attempting to promote BEFORE corroborating hypothesis must fail
  assert.throws(
    () =>
      acceptDiscoveryFromVerification({
        title: 'Premature promotion without corroboration',
        hypothesis,
        verification,
        acceptedBy: 'Principal Scientist',
      }),
    ScientificIntegrityError,
  );

  const corroborated = transitionHypothesis(hypothesis, 'corroborated', {
    verificationId: verification.id,
  });

  const discovery = acceptDiscoveryFromVerification({
    title: 'Cache-Oblivious Block Transpose Cuts L1 Misses > 40%',
    hypothesis: corroborated,
    verification,
    acceptedBy: 'Principal Scientist',
  });

  assert.equal(discovery.epistemicClass, 'DISCOVERY');
  assert.equal(discovery.verificationId, verification.id);
  assert.equal(discovery.replicatedExperimentIds.length, 2);
});

test('marks verification needs_replication when below threshold and blocks Discovery', () => {
  const { task, hypothesis, evidence, exp1 } = buildFixture();

  const verification = evaluateHypothesisVerification({
    task,
    hypothesis,
    evidenceList: [evidence],
    experiments: [exp1],
    verifier: 'GHOST Verification Engine',
    minReplications: 2,
  });

  assert.equal(verification.status, 'needs_replication');
  assert.equal(verification.reproducible, false);
  assert.equal(verification.replicationCount, 1);

  assert.throws(
    () =>
      acceptDiscoveryFromVerification({
        title: 'Unverified single-run discovery',
        hypothesis,
        verification,
        acceptedBy: 'Principal Scientist',
      }),
    ScientificIntegrityError,
  );
});

test('rejects verification when contradicting evidence exists and enforces valid verification transitions', () => {
  const { task, hypothesis, evidence, exp1, exp2 } = buildFixture();

  const contradicting = createEvidence({
    id: 'ev-ver-contra',
    taskId: task.id,
    hypothesisId: hypothesis.id,
    source: 'Hardware Counter Audit #77',
    claim: 'Physical hardware prefetcher reduced miss improvement to 11%.',
    reliability: 'high',
    relationship: 'contradicting',
    limitations: ['x86_64 Zen4 silicon with hardware stride prefetcher active.'],
  });

  const rejected = evaluateHypothesisVerification({
    task,
    hypothesis,
    evidenceList: [evidence, contradicting],
    experiments: [exp1, exp2],
    verifier: 'GHOST Verification Engine',
  });

  assert.equal(rejected.status, 'rejected');
  assert.ok(rejected.confidence <= 0.49);

  // Rejected is terminal: cannot transition rejected -> verified
  assert.throws(() => transitionVerification(rejected, 'verified'), StateTransitionError);
});
