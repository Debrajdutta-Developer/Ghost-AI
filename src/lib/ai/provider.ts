/**
 * Provider-agnostic AIProvider boundary for GHOST AI.
 *
 * Application and domain layers depend ONLY on this interface and never on
 * vendor-specific SDK types (e.g. @google/genai or openai).
 */

import type { ResearchDomain } from '../../types/domain.ts';
import type { ConversationIntent } from './intent-router.ts';
import type { TaskPersona } from './orchestrator.ts';

export type ResearchAnalysisMode =
  | 'propose_hypothesis'
  | 'critique_evidence'
  | 'design_experiment';

export interface AIAttachment {
  name: string;
  mimeType: string;
  size: number;
  data: string;
}

export interface AIResearchRequest {
  taskQuestion: string;
  domain: ResearchDomain;
  mode: ResearchAnalysisMode;
  contextSummary: string;
  intent?: ConversationIntent;
  persona?: TaskPersona;
  modelTier?: 'default' | 'advanced';
  attachments?: AIAttachment[];
}

export interface AITeacherReview {
  status: 'completed' | 'unavailable';
  model: string;
  summary?: string;
  proposedStatements?: string[];
  identifiedLimitations?: string[];
  disagreementNotes?: string[];
  interpretation: string;
}

export interface AISearchDiscovery {
  status: 'not_requested' | 'completed' | 'unavailable';
  query?: string;
  results: Array<{
    title: string;
    url: string;
    description: string;
    publishedAt?: string;
    age?: string;
  }>;
  autoSelectedCount: number;
  limitations: string[];
}

export interface AISourceEvidenceSummary {
  sources: Array<{
    id: string;
    title: string;
    locator: string;
    publisher?: string;
    retrievedAt: string;
    contentSha256: string;
  }>;
  searchDiscovery: AISearchDiscovery;
  citationIntegrity?: { status: string; unknownCitationIds: string[] };
  contentIntegrity?: Array<{ sourceId: string; valid: boolean }>;
  evidenceAdjudication?: unknown;
  semanticVerification?: { status: string; claims?: Array<{ claim: string; status: string }> };
  persistence?: { status: string };
  limitations: string[];
}

export interface LiveIntelligenceMetadata {
  kind: 'weather' | 'news';
  status: 'available' | 'unavailable';
  provider?: string;
  retrievedAt?: string;
  location?: string;
  sources?: Array<{ title: string; url: string; publishedAt?: string }>;
  note?: string;
}

export interface AIResearchResponse {
  provider: string;
  model: string;
  epistemicLabel: 'HYPOTHESIS_PROPOSAL' | 'EVIDENCE_CRITIQUE' | 'EXPERIMENT_DESIGN';
  summary: string;
  proposedStatements: string[];
  falsificationCriteria: string;
  identifiedLimitations: string[];
  /** Ordered research workflow; proposals only, never proof of execution. */
  researchPlan?: string[];
  /** Missing evidence needed before confidence can increase. */
  evidenceGaps?: string[];
  /** Strong alternative explanations or counterarguments to test. */
  counterarguments?: string[];
  generatedAt: string;
  responseKind?: 'conversation' | 'research';
  intent?: ConversationIntent;
  teacherReview?: AITeacherReview;
  /** Search and source provenance metadata returned by the server-side research pipeline. */
  searchDiscovery?: AISearchDiscovery;
  sourceEvidence?: AISourceEvidenceSummary;
  /** Live external data used as timestamped context for this answer. */
  liveData?: LiveIntelligenceMetadata;
}

export interface AIProviderStatus {
  provider: string;
  model: string;
  configured: boolean;
  sandboxMode: string;
}

export type AIProviderErrorCode =
  | 'CONFIG_ERROR'
  | 'AUTH_ERROR'
  | 'MODEL_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'UPSTREAM_ERROR';

export class AIProviderError extends Error {
  public readonly code: AIProviderErrorCode;
  public readonly statusCode: number;
  public readonly publicMessage: string;

  constructor(code: AIProviderErrorCode, statusCode: number, publicMessage: string) {
    super(publicMessage);
    this.name = 'AIProviderError';
    this.code = code;
    this.statusCode = statusCode;
    this.publicMessage = publicMessage;
  }
}

export interface AIRequestOptions {
  signal?: AbortSignal;
}

export interface AIEvidenceAssessmentRequest {
  claim: string;
  claimType: string;
  source: { id: string; title: string; content: string; sha256: string };
}

export interface AIEvidenceAssessmentResponse {
  relation: 'supports' | 'contradicts' | 'insufficient' | 'irrelevant';
  confidence: 'low' | 'medium' | 'high';
  explanation: string;
}

export type AIStreamDeltaHandler = (delta: string) => void;

export interface AIProvider {
  readonly providerName: string;
  getStatus(): Promise<AIProviderStatus>;
  analyzeResearch(
    request: AIResearchRequest,
    options?: AIRequestOptions,
  ): Promise<AIResearchResponse>;
  /** Optional true upstream token stream. Deltas are raw provider text; callers must parse/validate the completed response. */
  streamResearch?(
    request: AIResearchRequest,
    onDelta: AIStreamDeltaHandler,
    options?: AIRequestOptions,
  ): Promise<AIResearchResponse>;
  /** Optional, separately invoked evidence assessment; never treated as proof. */
  assessEvidence?(
    request: AIEvidenceAssessmentRequest,
    options?: AIRequestOptions,
  ): Promise<AIEvidenceAssessmentResponse>;
}
