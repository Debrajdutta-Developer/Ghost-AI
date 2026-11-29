/**
 * GHOST AI — Core Scientific Domain Model
 *
 * Explicitly separates:
 *   FACT        -> Established statement backed by traceable evidence
 *   HYPOTHESIS  -> Proposed, falsifiable explanation (never treated as fact)
 *   EXPERIMENT  -> Controlled test performed with reproducibility metadata
 *   VERIFICATION-> Independent evaluation of hypothesis, evidence, and experiments
 *   DISCOVERY   -> Claim accepted ONLY after reproducible verification passes
 */

export type EpistemicClass =
  | 'FACT'
  | 'HYPOTHESIS'
  | 'EXPERIMENT'
  | 'VERIFICATION'
  | 'DISCOVERY';

export type ResearchDomain =
  | 'mathematics_theoretical'
  | 'physics_quantum'
  | 'chemistry_biology'
  | 'ai_ml'
  | 'computer_science_algorithms'
  | 'robotics_engineering'
  | 'cybersecurity_defense';

export const RESEARCH_DOMAIN_LABELS: Record<ResearchDomain, string> = {
  mathematics_theoretical: 'Mathematics & Theoretical',
  physics_quantum: 'Physics & Quantum Computing',
  chemistry_biology: 'Chemistry & Biology',
  ai_ml: 'AI & Machine Learning',
  computer_science_algorithms: 'Computer Science & Algorithms',
  robotics_engineering: 'Robotics & Engineering',
  cybersecurity_defense: 'Defensive Cybersecurity',
};

export type TaskStatus =
  | 'proposed'
  | 'active'
  | 'under_verification'
  | 'completed'
  | 'blocked'
  | 'archived';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface ResearchTaskMetadata {
  domain: ResearchDomain;
  createdBy: string;
  limitations: string[];
  cybersecurityAuthorizationRef?: string;
  tags: string[];
}

export interface ResearchTask {
  readonly epistemicClass: 'FACT' | 'HYPOTHESIS';
  id: string;
  title: string;
  question: string;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: string;
  updatedAt: string;
  metadata: ResearchTaskMetadata;
}

export interface FactStatement {
  readonly epistemicClass: 'FACT';
  id: string;
  taskId: string;
  statement: string;
  evidenceIds: string[];
  sourceReference: string;
  verifiedAt: string;
}

export type HypothesisStatus =
  | 'draft'
  | 'proposed'
  | 'under_test'
  | 'corroborated'
  | 'refuted'
  | 'inconclusive'
  | 'retracted';

export interface Hypothesis {
  readonly epistemicClass: 'HYPOTHESIS';
  id: string;
  taskId: string;
  statement: string;
  falsificationCriteria: string;
  confidence: number; // 0.0 to 1.0
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  status: HypothesisStatus;
  verificationId?: string;
  limitations: string[];
  createdAt: string;
  updatedAt: string;
}

export type EvidenceReliability = 'high' | 'moderate' | 'low' | 'unverified';
export type EvidenceRelationship = 'supporting' | 'contradicting' | 'neutral';

export interface Evidence {
  readonly epistemicClass: 'FACT';
  id: string;
  taskId: string;
  hypothesisId?: string;
  source: string;
  claim: string;
  reliability: EvidenceReliability;
  relationship: EvidenceRelationship;
  timestamp: string;
  limitations: string[];
}

export type ExperimentStatus =
  | 'planned'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'aborted'
  | 'invalidated';

export interface ReproducibilityInfo {
  deterministic: boolean;
  seed?: number;
  environment: string;
  codeRevision: string;
  replicationCount: number;
}

export interface Experiment {
  readonly epistemicClass: 'EXPERIMENT';
  id: string;
  taskId: string;
  hypothesisId: string;
  objective: string;
  methodology: string;
  inputs: Record<string, string | number | boolean>;
  expectedResult: string;
  actualResult: string | null;
  status: ExperimentStatus;
  failureReason?: string;
  reproducibility: ReproducibilityInfo;
  limitations: string[];
  startedAt?: string;
  completedAt?: string;
}

export type VerificationStatus =
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'needs_replication'
  | 'inconclusive';

export interface VerificationCheckItem {
  name: string;
  passed: boolean;
  details: string;
}

export interface Verification {
  readonly epistemicClass: 'VERIFICATION';
  id: string;
  taskId: string;
  targetType: 'hypothesis' | 'experiment';
  targetId: string;
  method: string;
  evidenceIds: string[];
  experimentIds: string[];
  resultSummary: string;
  checks: VerificationCheckItem[];
  reproducible: boolean;
  replicationCount: number;
  confidence: number; // 0.0 to 1.0
  verifier: string;
  status: VerificationStatus;
  limitations: string[];
  verifiedAt: string;
}

export interface DiscoveryClaim {
  readonly epistemicClass: 'DISCOVERY';
  id: string;
  taskId: string;
  hypothesisId: string;
  verificationId: string;
  title: string;
  statement: string;
  supportingEvidenceIds: string[];
  replicatedExperimentIds: string[];
  confidence: number;
  limitations: string[];
  acceptedBy: string;
  acceptedAt: string;
}

export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainValidationError';
  }
}

export class ScientificIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScientificIntegrityError';
  }
}

export class StateTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StateTransitionError';
  }
}

export class SecurityPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecurityPolicyError';
  }
}
