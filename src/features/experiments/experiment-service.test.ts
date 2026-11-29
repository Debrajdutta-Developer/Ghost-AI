import test from 'node:test';
import assert from 'node:assert/strict';
import { createExperiment, transitionExperiment } from './experiment-service';
import { ScientificIntegrityError, StateTransitionError } from '../../types/domain';

test('tracks planned -> running -> succeeded experiment with reproducibility metadata', () => {
  const planned = createExperiment({
    taskId: 'task-001',
    hypothesisId: 'hyp-001',
    objective: 'Benchmark recursive block transpose L1 cache misses.',
    methodology: 'Run deterministic CacheSim trace on 4096x4096 float64 matrix.',
    inputs: { matrixN: 4096, baseBlock: 32 },
    expectedResult: 'L1 miss reduction >= 35%.',
    reproducibility: {
      deterministic: true,
      seed: 42,
      environment: 'sandbox-linux-x64',
      codeRevision: 'rev-abc123',
      replicationCount: 0,
    },
    limitations: ['Single-core simulator only.'],
  });

  assert.equal(planned.status, 'planned');

  const running = transitionExperiment(planned, 'running');
  assert.equal(running.status, 'running');
  assert.ok(running.startedAt);

  const succeeded = transitionExperiment(running, 'succeeded', {
    actualResult: '41.4% L1 miss reduction verified against checksum.',
    replicationCount: 2,
  });
  assert.equal(succeeded.status, 'succeeded');
  assert.equal(succeeded.reproducibility.replicationCount, 2);
  assert.ok(succeeded.completedAt);
});

test('tracks failed experiments and requires explicit failureReason', () => {
  const running = transitionExperiment(
    createExperiment({
      taskId: 'task-002',
      hypothesisId: 'hyp-002',
      objective: 'Test explicit Euler integrator on stiff PDE grid.',
      methodology: 'Integrate 1000 steps at dt=0.05 in sandbox.',
      inputs: { dt: 0.05, steps: 1000 },
      expectedResult: 'Bounded L2 norm throughout integration.',
      reproducibility: {
        deterministic: true,
        seed: 7,
        environment: 'sandbox-pde',
        codeRevision: 'rev-def456',
        replicationCount: 0,
      },
      limitations: ['Explicit time-stepping without adaptive control.'],
    }),
    'running',
  );

  // Failing without failureReason must be rejected
  assert.throws(() => transitionExperiment(running, 'failed'), ScientificIntegrityError);

  const failed = transitionExperiment(running, 'failed', {
    actualResult: 'Overflow occurred at step 142.',
    failureReason: 'CFL stability condition violated for dt=0.05.',
  });
  assert.equal(failed.status, 'failed');
  assert.match(failed.failureReason ?? '', /CFL stability/);
});

test('rejects invalid experiment state transitions', () => {
  const planned = createExperiment({
    taskId: 'task-001',
    hypothesisId: 'hyp-001',
    objective: 'Validate sorting comparator determinism.',
    methodology: 'Execute 500 randomized arrays with fixed seed.',
    inputs: { trials: 500 },
    expectedResult: 'Zero unstable tie-order mutations.',
    reproducibility: {
      deterministic: true,
      seed: 99,
      environment: 'sandbox-node',
      codeRevision: 'rev-999',
      replicationCount: 0,
    },
    limitations: ['Synthetic integer keys only.'],
  });

  // Cannot jump directly from planned -> succeeded without running
  assert.throws(
    () =>
      transitionExperiment(planned, 'succeeded', {
        actualResult: 'Passed all trials.',
      }),
    StateTransitionError,
  );
});
