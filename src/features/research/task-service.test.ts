import test from 'node:test';
import assert from 'node:assert/strict';
import { createResearchTask, transitionResearchTask } from './task-service';
import {
  DomainValidationError,
  SecurityPolicyError,
  StateTransitionError,
} from '../../types/domain';

test('creates a valid ResearchTask with required metadata and timestamps', () => {
  const task = createResearchTask({
    title: 'Symplectic Integrator Energy Conservation',
    question: 'Does fourth-order Forest-Ruth integration bound energy drift below 1e-8 over 1e6 steps?',
    domain: 'mathematics_theoretical',
    priority: 'high',
    createdBy: 'Dr. L. Chen',
    limitations: ['Tested on separable Hamiltonians only.'],
    tags: ['numerical-analysis', 'hamiltonian'],
  });

  assert.equal(task.status, 'proposed');
  assert.equal(task.priority, 'high');
  assert.equal(task.metadata.domain, 'mathematics_theoretical');
  assert.ok(task.id.startsWith('task-'));
  assert.ok(Date.parse(task.createdAt) > 0);
});

test('rejects invalid or incomplete ResearchTask inputs', () => {
  assert.throws(
    () =>
      createResearchTask({
        title: 'Hi',
        question: 'Valid long research question for testing validation rules.',
        domain: 'ai_ml',
        createdBy: 'Dr. L. Chen',
      }),
    DomainValidationError,
  );

  assert.throws(
    () =>
      createResearchTask({
        title: 'Valid research title',
        question: 'Too short',
        domain: 'ai_ml',
        createdBy: 'Dr. L. Chen',
      }),
    DomainValidationError,
  );

  assert.throws(
    () =>
      createResearchTask({
        title: 'Defensive IDS evaluation without auth ref',
        question: 'Measure false-negative rate on synthetic telemetry logs in lab VLAN.',
        domain: 'cybersecurity_defense',
        createdBy: 'Analyst',
      }),
    SecurityPolicyError,
  );
});

test('enforces valid ResearchTask lifecycle transitions and rejects illegal jumps', () => {
  const proposed = createResearchTask({
    title: 'Quantum circuit depth compression',
    question: 'Can ZX-calculus rewrite rules cut T-gate count by 20% on 10-qubit circuits?',
    domain: 'physics_quantum',
    createdBy: 'Quantum Lab',
  });

  const active = transitionResearchTask(proposed, 'active');
  assert.equal(active.status, 'active');

  const underVerification = transitionResearchTask(active, 'under_verification');
  assert.equal(underVerification.status, 'under_verification');

  const completed = transitionResearchTask(underVerification, 'completed');
  assert.equal(completed.status, 'completed');

  // Direct jump from proposed -> completed must fail
  assert.throws(() => transitionResearchTask(proposed, 'completed'), StateTransitionError);
  // Archived or completed cannot jump back to active
  assert.throws(() => transitionResearchTask(completed, 'active'), StateTransitionError);
});
