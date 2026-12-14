/**
 * Experiment domain service enforcing controlled reproducibility metadata,
 * explicit failure tracking, and valid execution state transitions.
 */

import {
  DomainValidationError,
  ScientificIntegrityError,
  StateTransitionError,
  type Experiment,
  type ExperimentStatus,
  type ReproducibilityInfo,
} from '../../types/domain.ts';
import { assertNoHardcodedSecrets } from '../../lib/security/policy.ts';

const ALLOWED_EXPERIMENT_TRANSITIONS: Record<ExperimentStatus, ReadonlySet<ExperimentStatus>> = {
  planned: new Set(['running', 'aborted']),
  running: new Set(['succeeded', 'failed', 'aborted']),
  succeeded: new Set(['invalidated']),
  failed: new Set(['invalidated']),
  aborted: new Set(['invalidated']),
  invalidated: new Set([]),
};

export interface CreateExperimentInput {
  id?: string;
  taskId: string;
  hypothesisId: string;
  objective: string;
  methodology: string;
  inputs: Record<string, string | number | boolean>;
  expectedResult: string;
  actualResult?: string | null;
  status?: ExperimentStatus;
  failureReason?: string;
  reproducibility: ReproducibilityInfo;
  limitations: string[];
  startedAt?: string;
  completedAt?: string;
}

export function validateExperiment(experiment: Experiment): void {
  if (!experiment.taskId || !experiment.hypothesisId) {
    throw new DomainValidationError('Experiment must reference both taskId and hypothesisId.');
  }
  if (!experiment.objective || experiment.objective.trim().length < 8) {
    throw new DomainValidationError('Experiment objective must be at least 8 characters.');
  }
  if (!experiment.methodology || experiment.methodology.trim().length < 10) {
    throw new DomainValidationError('Experiment methodology must be at least 10 characters.');
  }
  if (!experiment.expectedResult || experiment.expectedResult.trim().length < 5) {
    throw new DomainValidationError('Experiment expectedResult must be specified.');
  }
  if (!experiment.reproducibility.environment.trim() || !experiment.reproducibility.codeRevision.trim()) {
    throw new DomainValidationError(
      'Experiment reproducibility must include environment and codeRevision.',
    );
  }
  if (
    !Number.isInteger(experiment.reproducibility.replicationCount) ||
    experiment.reproducibility.replicationCount < 0
  ) {
    throw new DomainValidationError('replicationCount must be a non-negative integer.');
  }

  assertNoHardcodedSecrets(experiment.methodology, 'experiment methodology');
  if (experiment.actualResult) {
    assertNoHardcodedSecrets(experiment.actualResult, 'experiment actualResult');
  }

  if (
    experiment.startedAt &&
    experiment.completedAt &&
    Date.parse(experiment.completedAt) < Date.parse(experiment.startedAt)
  ) {
    throw new DomainValidationError('Experiment completedAt cannot precede startedAt.');
  }

  if (experiment.status === 'succeeded') {
    if (!experiment.actualResult || experiment.actualResult.trim().length < 5) {
      throw new ScientificIntegrityError(
        'A succeeded experiment must record an explicit actualResult.',
      );
    }
    if (experiment.failureReason) {
      throw new ScientificIntegrityError(
        'A succeeded experiment must not carry a failureReason.',
      );
    }
    if (experiment.limitations.length === 0) {
      throw new ScientificIntegrityError(
        'Completed experiments must document at least one limitation.',
      );
    }
  }

  if (
    experiment.status === 'failed' ||
    experiment.status === 'aborted' ||
    experiment.status === 'invalidated'
  ) {
    if (!experiment.failureReason || experiment.failureReason.trim().length < 5) {
      throw new ScientificIntegrityError(
        `Experiment with status '${experiment.status}' must record a failureReason.`,
      );
    }
    if (experiment.limitations.length === 0) {
      throw new ScientificIntegrityError(
        `Experiment with status '${experiment.status}' must record at least one limitation.`,
      );
    }
  }
}

export function createExperiment(input: CreateExperimentInput): Experiment {
  const experiment: Experiment = {
    epistemicClass: 'EXPERIMENT',
    id: input.id?.trim() || `exp-${crypto.randomUUID().slice(0, 8)}`,
    taskId: input.taskId.trim(),
    hypothesisId: input.hypothesisId.trim(),
    objective: input.objective.trim(),
    methodology: input.methodology.trim(),
    inputs: { ...input.inputs },
    expectedResult: input.expectedResult.trim(),
    actualResult: input.actualResult ? input.actualResult.trim() : null,
    status: input.status ?? 'planned',
    failureReason: input.failureReason?.trim() || undefined,
    reproducibility: {
      deterministic: input.reproducibility.deterministic,
      seed: input.reproducibility.seed,
      environment: input.reproducibility.environment.trim(),
      codeRevision: input.reproducibility.codeRevision.trim(),
      replicationCount: input.reproducibility.replicationCount,
    },
    limitations: input.limitations.map((item) => item.trim()).filter(Boolean),
    startedAt: input.startedAt,
    completedAt: input.completedAt,
  };

  validateExperiment(experiment);
  return experiment;
}

export function transitionExperiment(
  experiment: Experiment,
  nextStatus: ExperimentStatus,
  outcome?: {
    actualResult?: string;
    failureReason?: string;
    replicationCount?: number;
    limitations?: string[];
    now?: string;
  },
): Experiment {
  const allowed = ALLOWED_EXPERIMENT_TRANSITIONS[experiment.status];
  if (!allowed.has(nextStatus)) {
    throw new StateTransitionError(
      `Invalid Experiment status transition: ${experiment.status} -> ${nextStatus}`,
    );
  }

  const now = outcome?.now ?? new Date().toISOString();
  const updated: Experiment = {
    ...experiment,
    status: nextStatus,
    actualResult: outcome?.actualResult?.trim() ?? experiment.actualResult,
    failureReason: outcome?.failureReason?.trim() ?? experiment.failureReason,
    limitations: outcome?.limitations
      ? outcome.limitations.map((item) => item.trim()).filter(Boolean)
      : experiment.limitations,
    reproducibility: {
      ...experiment.reproducibility,
      replicationCount:
        outcome?.replicationCount ?? experiment.reproducibility.replicationCount,
    },
    startedAt: nextStatus === 'running' ? experiment.startedAt ?? now : experiment.startedAt,
    completedAt:
      nextStatus === 'succeeded' || nextStatus === 'failed' || nextStatus === 'aborted'
        ? now
        : experiment.completedAt,
  };

  validateExperiment(updated);
  return updated;
}
