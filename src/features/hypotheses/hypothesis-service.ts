/**
 * Hypothesis domain service enforcing epistemic separation from facts
 * and mandatory verification linkage before corroboration.
 */

import {
  DomainValidationError,
  ScientificIntegrityError,
  StateTransitionError,
  type Hypothesis,
  type HypothesisStatus,
} from '../../types/domain.ts';
import { assertNoHardcodedSecrets } from '../../lib/security/policy.ts';

const ALLOWED_HYPOTHESIS_TRANSITIONS: Record<HypothesisStatus, ReadonlySet<HypothesisStatus>> = {
  draft: new Set(['proposed', 'retracted']),
  proposed: new Set(['under_test', 'retracted']),
  under_test: new Set(['corroborated', 'refuted', 'inconclusive', 'retracted']),
  inconclusive: new Set(['under_test', 'retracted']),
  corroborated: new Set(['retracted']),
  refuted: new Set(['retracted']),
  retracted: new Set([]),
};

export interface CreateHypothesisInput {
  id?: string;
  taskId: string;
  statement: string;
  falsificationCriteria: string;
  confidence: number;
  supportingEvidenceIds?: string[];
  contradictingEvidenceIds?: string[];
  limitations: string[];
  now?: string;
}

export function validateHypothesis(hypothesis: Hypothesis): void {
  if (!hypothesis.taskId || hypothesis.taskId.trim().length < 3) {
    throw new DomainValidationError('Hypothesis must reference a valid taskId.');
  }
  if (!hypothesis.statement || hypothesis.statement.trim().length < 10) {
    throw new DomainValidationError('Hypothesis statement must be at least 10 characters.');
  }
  if (!hypothesis.falsificationCriteria || hypothesis.falsificationCriteria.trim().length < 10) {
    throw new DomainValidationError(
      'Hypothesis must specify concrete falsificationCriteria (at least 10 characters).',
    );
  }
  if (
    typeof hypothesis.confidence !== 'number' ||
    !Number.isFinite(hypothesis.confidence) ||
    hypothesis.confidence < 0 ||
    hypothesis.confidence > 1
  ) {
    throw new DomainValidationError('Hypothesis confidence must be a finite number between 0 and 1.');
  }
  if (hypothesis.limitations.length === 0 || hypothesis.limitations.some((l) => !l.trim())) {
    throw new DomainValidationError('Hypothesis must document at least one non-empty limitation.');
  }

  assertNoHardcodedSecrets(hypothesis.statement, 'hypothesis statement');
  assertNoHardcodedSecrets(hypothesis.falsificationCriteria, 'falsificationCriteria');

  const overlap = hypothesis.supportingEvidenceIds.filter((id) =>
    hypothesis.contradictingEvidenceIds.includes(id),
  );
  if (overlap.length > 0) {
    throw new ScientificIntegrityError(
      `Evidence ID(s) cannot simultaneously support and contradict a hypothesis: ${overlap.join(', ')}`,
    );
  }

  if (hypothesis.status === 'corroborated' && !hypothesis.verificationId) {
    throw new ScientificIntegrityError(
      'A hypothesis cannot be marked corroborated without a linked verificationId.',
    );
  }
}

export function createHypothesis(input: CreateHypothesisInput): Hypothesis {
  const now = input.now ?? new Date().toISOString();
  const hypothesis: Hypothesis = {
    epistemicClass: 'HYPOTHESIS',
    id: input.id?.trim() || `hyp-${crypto.randomUUID().slice(0, 8)}`,
    taskId: input.taskId.trim(),
    statement: input.statement.trim(),
    falsificationCriteria: input.falsificationCriteria.trim(),
    confidence: input.confidence,
    supportingEvidenceIds: Array.from(new Set(input.supportingEvidenceIds ?? [])),
    contradictingEvidenceIds: Array.from(new Set(input.contradictingEvidenceIds ?? [])),
    status: 'draft',
    limitations: input.limitations.map((item) => item.trim()),
    createdAt: now,
    updatedAt: now,
  };

  validateHypothesis(hypothesis);
  return hypothesis;
}

export function transitionHypothesis(
  hypothesis: Hypothesis,
  nextStatus: HypothesisStatus,
  options?: { verificationId?: string; now?: string },
): Hypothesis {
  const allowed = ALLOWED_HYPOTHESIS_TRANSITIONS[hypothesis.status];
  if (!allowed.has(nextStatus)) {
    throw new StateTransitionError(
      `Invalid Hypothesis status transition: ${hypothesis.status} -> ${nextStatus}`,
    );
  }

  const verificationId = options?.verificationId ?? hypothesis.verificationId;
  if (nextStatus === 'corroborated' && !verificationId) {
    throw new ScientificIntegrityError(
      'Cannot corroborate hypothesis without a passing verificationId.',
    );
  }

  const updated: Hypothesis = {
    ...hypothesis,
    status: nextStatus,
    verificationId,
    updatedAt: options?.now ?? new Date().toISOString(),
  };
  validateHypothesis(updated);
  return updated;
}

export function linkEvidenceToHypothesis(
  hypothesis: Hypothesis,
  evidenceId: string,
  relationship: 'supporting' | 'contradicting' | 'neutral',
): Hypothesis {
  if (relationship === 'neutral') {
    return hypothesis;
  }
  const supporting = hypothesis.supportingEvidenceIds.filter((id) => id !== evidenceId);
  const contradicting = hypothesis.contradictingEvidenceIds.filter((id) => id !== evidenceId);

  if (relationship === 'supporting') {
    supporting.push(evidenceId);
  } else {
    contradicting.push(evidenceId);
  }

  const updated: Hypothesis = {
    ...hypothesis,
    supportingEvidenceIds: supporting,
    contradictingEvidenceIds: contradicting,
    updatedAt: new Date().toISOString(),
  };
  validateHypothesis(updated);
  return updated;
}
