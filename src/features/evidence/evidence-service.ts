/**
 * Evidence domain service enforcing traceable source provenance and
 * consistent supporting/contradicting relationship semantics.
 */

import {
  DomainValidationError,
  ScientificIntegrityError,
  type Evidence,
  type EvidenceRelationship,
  type EvidenceReliability,
} from '../../types/domain.ts';
import { assertNoHardcodedSecrets } from '../../lib/security/policy.ts';

const VALID_RELIABILITY: ReadonlySet<EvidenceReliability> = new Set([
  'high',
  'moderate',
  'low',
  'unverified',
]);

const VALID_RELATIONSHIPS: ReadonlySet<EvidenceRelationship> = new Set([
  'supporting',
  'contradicting',
  'neutral',
]);

export interface CreateEvidenceInput {
  id?: string;
  taskId: string;
  hypothesisId?: string;
  source: string;
  claim: string;
  reliability: EvidenceReliability;
  relationship: EvidenceRelationship;
  limitations: string[];
  timestamp?: string;
}

export function validateEvidence(evidence: Evidence): void {
  if (!evidence.taskId || evidence.taskId.trim().length < 3) {
    throw new DomainValidationError('Evidence must reference a valid taskId.');
  }
  if (!evidence.source || evidence.source.trim().length < 3) {
    throw new DomainValidationError('Evidence must specify a verifiable source.');
  }
  if (!evidence.claim || evidence.claim.trim().length < 10) {
    throw new DomainValidationError('Evidence claim must be at least 10 characters.');
  }
  if (!VALID_RELIABILITY.has(evidence.reliability)) {
    throw new DomainValidationError(`Invalid evidence reliability: ${evidence.reliability}`);
  }
  if (!VALID_RELATIONSHIPS.has(evidence.relationship)) {
    throw new DomainValidationError(`Invalid evidence relationship: ${evidence.relationship}`);
  }
  if (evidence.limitations.length === 0 || evidence.limitations.some((l) => !l.trim())) {
    throw new DomainValidationError('Evidence must document at least one non-empty limitation.');
  }
  if (
    (evidence.relationship === 'supporting' || evidence.relationship === 'contradicting') &&
    (!evidence.hypothesisId || evidence.hypothesisId.trim().length < 3)
  ) {
    throw new ScientificIntegrityError(
      `Evidence marked '${evidence.relationship}' must reference a hypothesisId.`,
    );
  }
  if (Number.isNaN(Date.parse(evidence.timestamp))) {
    throw new DomainValidationError('Evidence timestamp must be a valid ISO timestamp.');
  }

  assertNoHardcodedSecrets(evidence.source, 'evidence source');
  assertNoHardcodedSecrets(evidence.claim, 'evidence claim');
}

export function createEvidence(input: CreateEvidenceInput): Evidence {
  const evidence: Evidence = {
    epistemicClass: 'FACT',
    id: input.id?.trim() || `ev-${crypto.randomUUID().slice(0, 8)}`,
    taskId: input.taskId.trim(),
    hypothesisId: input.hypothesisId?.trim() || undefined,
    source: input.source.trim(),
    claim: input.claim.trim(),
    reliability: input.reliability,
    relationship: input.relationship,
    timestamp: input.timestamp ?? new Date().toISOString(),
    limitations: input.limitations.map((item) => item.trim()),
  };

  validateEvidence(evidence);
  return evidence;
}
