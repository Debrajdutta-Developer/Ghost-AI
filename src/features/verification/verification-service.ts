/**
 * Verification domain service and Discovery acceptance gate.
 *
 * Enforces the core scientific integrity rule:
 *   An unverified or non-reproducible hypothesis can NEVER be accepted as a Discovery.
 */

import {
  DomainValidationError,
  ScientificIntegrityError,
  StateTransitionError,
  type DiscoveryClaim,
  type Evidence,
  type Experiment,
  type Hypothesis,
  type ResearchTask,
  type Verification,
  type VerificationCheckItem,
  type VerificationStatus,
} from '../../types/domain.ts';

const ALLOWED_VERIFICATION_TRANSITIONS: Record<VerificationStatus, ReadonlySet<VerificationStatus>> = {
  pending: new Set(['verified', 'rejected', 'needs_replication', 'inconclusive']),
  needs_replication: new Set(['verified', 'rejected', 'inconclusive']),
  inconclusive: new Set(['verified', 'rejected', 'needs_replication']),
  verified: new Set(['rejected']),
  rejected: new Set([]),
};

export function validateVerification(verification: Verification): void {
  if (!verification.taskId || !verification.targetId) {
    throw new DomainValidationError('Verification must reference taskId and targetId.');
  }
  if (!verification.method || verification.method.trim().length < 5) {
    throw new DomainValidationError('Verification method must be at least 5 characters.');
  }
  if (!verification.verifier || verification.verifier.trim().length < 2) {
    throw new DomainValidationError('Verification must record a verifier identity.');
  }
  if (
    !Number.isFinite(verification.confidence) ||
    verification.confidence < 0 ||
    verification.confidence > 1
  ) {
    throw new DomainValidationError('Verification confidence must be between 0 and 1.');
  }
  if (verification.checks.length === 0) {
    throw new DomainValidationError('Verification must include at least one VerificationCheckItem.');
  }
  if (verification.limitations.length === 0 || verification.limitations.some((l) => !l.trim())) {
    throw new DomainValidationError('Verification must document at least one limitation.');
  }

  if (verification.status === 'verified') {
    if (!verification.reproducible) {
      throw new ScientificIntegrityError(
        'A verified status requires reproducible=true.',
      );
    }
    if (verification.replicationCount < 1) {
      throw new ScientificIntegrityError(
        'A verified status requires at least 1 deterministic replication.',
      );
    }
    if (verification.checks.some((check) => !check.passed)) {
      throw new ScientificIntegrityError(
        'A verified status cannot contain failed verification checks.',
      );
    }
  }
}

export function transitionVerification(
  verification: Verification,
  nextStatus: VerificationStatus,
  now = new Date().toISOString(),
): Verification {
  const allowed = ALLOWED_VERIFICATION_TRANSITIONS[verification.status];
  if (!allowed.has(nextStatus)) {
    throw new StateTransitionError(
      `Invalid Verification status transition: ${verification.status} -> ${nextStatus}`,
    );
  }
  const updated: Verification = {
    ...verification,
    status: nextStatus,
    verifiedAt: now,
  };
  validateVerification(updated);
  return updated;
}

export interface EvaluateHypothesisInput {
  task: ResearchTask;
  hypothesis: Hypothesis;
  evidenceList: Evidence[];
  experiments: Experiment[];
  verifier: string;
  method?: string;
  minReplications?: number;
  now?: string;
}

export function evaluateHypothesisVerification(input: EvaluateHypothesisInput): Verification {
  const minReplications = input.minReplications ?? 2;
  if (input.hypothesis.taskId !== input.task.id) {
    throw new ScientificIntegrityError('Hypothesis taskId does not match ResearchTask id.');
  }

  const scopedEvidence = input.evidenceList.filter(
    (ev) => ev.taskId === input.task.id && ev.hypothesisId === input.hypothesis.id,
  );
  const scopedExperiments = input.experiments.filter(
    (exp) => exp.taskId === input.task.id && exp.hypothesisId === input.hypothesis.id,
  );

  const supporting = scopedEvidence.filter((ev) => ev.relationship === 'supporting');
  const contradicting = scopedEvidence.filter((ev) => ev.relationship === 'contradicting');
  const highOrModerateSupport = supporting.filter(
    (ev) => ev.reliability === 'high' || ev.reliability === 'moderate',
  );

  const succeededDeterministic = scopedExperiments.filter(
    (exp) => exp.status === 'succeeded' && exp.reproducibility.deterministic,
  );
  const failedOrAborted = scopedExperiments.filter(
    (exp) => exp.status === 'failed' || exp.status === 'aborted',
  );
  const totalReplications = succeededDeterministic.reduce(
    (acc, exp) => acc + Math.max(1, exp.reproducibility.replicationCount),
    0,
  );

  const evidenceCheckPassed = highOrModerateSupport.length >= 1 && contradicting.length === 0;
  const reproducible = totalReplications >= minReplications && succeededDeterministic.length >= 1;

  const collectedLimitations = Array.from(
    new Set([
      ...input.hypothesis.limitations,
      ...scopedEvidence.flatMap((ev) => ev.limitations),
      ...scopedExperiments.flatMap((exp) => exp.limitations),
      ...failedOrAborted.map((exp) => `Failed/aborted experiment (${exp.id}): ${exp.failureReason}`),
    ]),
  ).filter((item) => item.trim().length > 0);

  const limitationsDocumented = collectedLimitations.length >= 1;

  const checks: VerificationCheckItem[] = [
    {
      name: 'Evidence sufficiency and non-contradiction',
      passed: evidenceCheckPassed,
      details: `${highOrModerateSupport.length} reliable supporting record(s), ${contradicting.length} contradicting record(s).`,
    },
    {
      name: 'Reproducible deterministic replications',
      passed: reproducible,
      details: `${totalReplications} deterministic replication(s) completed; threshold requires ${minReplications}. ${failedOrAborted.length} failed/aborted run(s) tracked.`,
    },
    {
      name: 'Limitations and uncertainty documented',
      passed: limitationsDocumented,
      details: `${collectedLimitations.length} explicit limitation(s) recorded across hypothesis, evidence, and experiments.`,
    },
  ];

  let status: VerificationStatus;
  let resultSummary: string;

  if (contradicting.length > 0) {
    status = 'rejected';
    resultSummary =
      'Rejected due to contradicting evidence linked to the hypothesis. Cannot promote to discovery.';
  } else if (highOrModerateSupport.length === 0) {
    status = failedOrAborted.length > 0 ? 'rejected' : 'inconclusive';
    resultSummary =
      'Insufficient reliable supporting evidence to substantiate the hypothesis.';
  } else if (!reproducible) {
    status = 'needs_replication';
    resultSummary = `Reproducibility threshold unmet (${totalReplications}/${minReplications} deterministic replications).`;
  } else if (!limitationsDocumented) {
    status = 'inconclusive';
    resultSummary = 'Explicit scientific limitations are required before verification can pass.';
  } else {
    status = 'verified';
    resultSummary = `Verified across ${highOrModerateSupport.length} reliable evidence record(s) and ${totalReplications} deterministic replication(s).`;
  }

  const confidence =
    status === 'verified'
      ? Math.min(0.99, Math.max(0.5, input.hypothesis.confidence))
      : Math.min(0.49, input.hypothesis.confidence);

  const verification: Verification = {
    epistemicClass: 'VERIFICATION',
    id: `ver-${crypto.randomUUID().slice(0, 8)}`,
    taskId: input.task.id,
    targetType: 'hypothesis',
    targetId: input.hypothesis.id,
    method: input.method?.trim() || 'Deterministic Evidence & Replication Audit',
    evidenceIds: scopedEvidence.map((ev) => ev.id),
    experimentIds: scopedExperiments.map((exp) => exp.id),
    resultSummary,
    checks,
    reproducible,
    replicationCount: totalReplications,
    confidence,
    verifier: input.verifier.trim(),
    status,
    limitations:
      collectedLimitations.length > 0
        ? collectedLimitations
        : ['Full operational boundary conditions have not yet been established.'],
    verifiedAt: input.now ?? new Date().toISOString(),
  };

  validateVerification(verification);
  return verification;
}

export interface PromoteDiscoveryInput {
  title: string;
  hypothesis: Hypothesis;
  verification: Verification;
  acceptedBy: string;
  minReplications?: number;
  now?: string;
}

export function acceptDiscoveryFromVerification(input: PromoteDiscoveryInput): DiscoveryClaim {
  const minReplications = input.minReplications ?? 2;

  if (input.verification.targetId !== input.hypothesis.id) {
    throw new ScientificIntegrityError(
      'Verification record does not target the specified hypothesis.',
    );
  }
  if (input.verification.status !== 'verified') {
    throw new ScientificIntegrityError(
      `Cannot accept an unverified hypothesis as a Discovery (current verification status: ${input.verification.status}).`,
    );
  }
  if (!input.verification.reproducible || input.verification.replicationCount < minReplications) {
    throw new ScientificIntegrityError(
      `Discovery requires reproducible verification with at least ${minReplications} deterministic replications.`,
    );
  }
  if (input.hypothesis.status !== 'corroborated') {
    throw new ScientificIntegrityError(
      'Hypothesis must be in corroborated status linked to this verification before discovery acceptance.',
    );
  }
  if (input.hypothesis.verificationId !== input.verification.id) {
    throw new ScientificIntegrityError(
      'Hypothesis verificationId does not match the passing Verification record.',
    );
  }
  if (!input.title || input.title.trim().length < 5) {
    throw new DomainValidationError('Discovery title must be at least 5 characters.');
  }

  return {
    epistemicClass: 'DISCOVERY',
    id: `disc-${crypto.randomUUID().slice(0, 8)}`,
    taskId: input.hypothesis.taskId,
    hypothesisId: input.hypothesis.id,
    verificationId: input.verification.id,
    title: input.title.trim(),
    statement: input.hypothesis.statement,
    supportingEvidenceIds: [...input.hypothesis.supportingEvidenceIds],
    replicatedExperimentIds: [...input.verification.experimentIds],
    confidence: input.verification.confidence,
    limitations: [...input.verification.limitations],
    acceptedBy: input.acceptedBy.trim(),
    acceptedAt: input.now ?? new Date().toISOString(),
  };
}
