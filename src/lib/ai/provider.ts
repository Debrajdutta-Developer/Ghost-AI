/**
 * Provider-agnostic AIProvider boundary for GHOST AI.
 *
 * Application and domain layers depend ONLY on this interface and never on
 * vendor-specific SDK types (e.g. @google/genai).
 */

import type { ResearchDomain } from '../../types/domain.ts';

export type ResearchAnalysisMode =
  | 'propose_hypothesis'
  | 'critique_evidence'
  | 'design_experiment';

export interface AIResearchRequest {
  taskQuestion: string;
  domain: ResearchDomain;
  mode: ResearchAnalysisMode;
  contextSummary: string;
}

export interface AIResearchResponse {
  provider: string;
  model: string;
  epistemicLabel: 'HYPOTHESIS_PROPOSAL' | 'EVIDENCE_CRITIQUE' | 'EXPERIMENT_DESIGN';
  summary: string;
  proposedStatements: string[];
  falsificationCriteria: string;
  identifiedLimitations: string[];
  generatedAt: string;
}

export interface AIProviderStatus {
  provider: string;
  model: string;
  configured: boolean;
  sandboxMode: string;
}

export interface AIProvider {
  readonly providerName: string;
  getStatus(): Promise<AIProviderStatus>;
  analyzeResearch(request: AIResearchRequest): Promise<AIResearchResponse>;
}
