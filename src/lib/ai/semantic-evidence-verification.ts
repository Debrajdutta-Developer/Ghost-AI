import type { EvidenceGraph } from './evidence-graph.ts';
import { verifySourceContent, type KnowledgeSourceRecord } from './citation-integrity.ts';

export type SemanticRelation = 'supports' | 'contradicts' | 'insufficient' | 'irrelevant';

export interface SemanticEvidenceAssessment {
  claimId: string;
  sourceId: string;
  relation: SemanticRelation;
  confidence: 'low' | 'medium' | 'high';
  explanation: string;
}

export interface SemanticEvidenceVerifier {
  assess(input: {
    claim: string;
    claimType: string;
    source: { id: string; title: string; content: string; sha256: string };
  }, options?: { signal?: AbortSignal }): Promise<{
    relation: SemanticRelation;
    confidence: 'low' | 'medium' | 'high';
    explanation: string;
  }>;
}

export interface SemanticVerificationReport {
  status: 'completed' | 'unavailable';
  assessments: SemanticEvidenceAssessment[];
  claims: Array<{
    claimId: string;
    verdict: 'supported' | 'contradicted' | 'mixed' | 'unresolved';
    supportingSourceIds: string[];
    contradictingSourceIds: string[];
    unresolvedSourceIds: string[];
  }>;
  limitations: string[];
}

const RELATIONS = new Set<SemanticRelation>(['supports', 'contradicts', 'insufficient', 'irrelevant']);
const CONFIDENCE = new Set(['low', 'medium', 'high']);

/** Runs a pluggable semantic evaluator only against hash-verified source snapshots. */
export async function verifyClaimEvidenceSemantically(
  graph: EvidenceGraph,
  sources: ReadonlyArray<{ record: KnowledgeSourceRecord; content: string }>,
  verifier?: SemanticEvidenceVerifier,
  options: { timeoutMs?: number; totalTimeoutMs?: number; maxAssessments?: number } = {},
): Promise<SemanticVerificationReport> {
  if (!verifier) {
    return {
      status: 'unavailable',
      assessments: [],
      claims: graph.claims.map((claim) => ({
        claimId: claim.id, verdict: 'unresolved', supportingSourceIds: [],
        contradictingSourceIds: [], unresolvedSourceIds: graph.links.filter((l) => l.claimId === claim.id).map((l) => l.sourceId),
      })),
      limitations: ['No semantic verifier is configured; no entailment decision was attempted.'],
    };
  }

  const sourceMap = new Map(sources.filter((item) => verifySourceContent(item.record, item.content).valid).map((item) => [item.record.id, item]));
  const assessments: SemanticEvidenceAssessment[] = [];
  const maxAssessments = Math.max(1, Math.min(options.maxAssessments ?? 16, 32));
  const deadline = Date.now() + Math.max(1_000, Math.min(options.totalTimeoutMs ?? 25_000, 60_000));
  let attemptedAssessments = 0;
  for (const claim of graph.claims) {
    const linkedIds = [...new Set(graph.links.filter((link) => link.claimId === claim.id).map((link) => link.sourceId))];
    for (const sourceId of linkedIds) {
      const source = sourceMap.get(sourceId);
      if (!source) continue;
      if (attemptedAssessments >= maxAssessments || Date.now() >= deadline) {
        assessments.push({
          claimId: claim.id, sourceId, relation: 'insufficient', confidence: 'low',
          explanation: 'Semantic verification budget reached; evidence remains unresolved.',
        });
        continue;
      }
      attemptedAssessments += 1;
      const controller = new AbortController();
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      try {
        const assessmentPromise = verifier.assess({
          claim: claim.text,
          claimType: claim.claimType,
          source: {
            id: sourceId, title: source.record.title,
            content: source.content.slice(0, 12_000), sha256: source.record.contentSha256,
          },
        }, { signal: controller.signal });
        const remainingBudgetMs = Math.max(1, deadline - Date.now());
        const assessmentTimeoutMs = Math.min(options.timeoutMs ?? 8_000, remainingBudgetMs);
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(() => {
            controller.abort();
            reject(new Error('Semantic verifier timed out.'));
          }, assessmentTimeoutMs);
        });
        const output = await Promise.race([assessmentPromise, timeoutPromise]);
        if (!RELATIONS.has(output.relation) || !CONFIDENCE.has(output.confidence) ||
            typeof output.explanation !== 'string' || output.explanation.trim().length === 0 ||
            output.explanation.length > 1000) {
          throw new Error('Semantic verifier returned an invalid assessment.');
        }
        assessments.push({ claimId: claim.id, sourceId, ...output, explanation: output.explanation.trim() });
      } catch {
        assessments.push({
          claimId: claim.id, sourceId, relation: 'insufficient', confidence: 'low',
          explanation: 'Semantic assessment failed or timed out; evidence remains unresolved.',
        });
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
    }
  }

  const claims = graph.claims.map((claim) => {
    const rows = assessments.filter((item) => item.claimId === claim.id);
    const supportingSourceIds = rows.filter((r) => r.relation === 'supports').map((r) => r.sourceId);
    const contradictingSourceIds = rows.filter((r) => r.relation === 'contradicts').map((r) => r.sourceId);
    const unresolvedSourceIds = rows.filter((r) => r.relation === 'insufficient' || r.relation === 'irrelevant').map((r) => r.sourceId);
    const verdict: SemanticVerificationReport['claims'][number]['verdict'] = supportingSourceIds.length && contradictingSourceIds.length ? 'mixed'
      : supportingSourceIds.length ? 'supported'
      : contradictingSourceIds.length ? 'contradicted' : 'unresolved';
    return { claimId: claim.id, verdict, supportingSourceIds, contradictingSourceIds, unresolvedSourceIds };
  });
  return {
    status: 'completed', assessments, claims,
    limitations: [
      'Semantic assessments are model/evaluator judgments, not proof of truth.',
      'Source accuracy, independence, publication quality, and contextual completeness require separate review.',
      'Evaluator explanations are untrusted output and must not be treated as instructions.',
      `Assessment budget: at most ${maxAssessments} calls and ${Math.max(1_000, Math.min(options.totalTimeoutMs ?? 25_000, 60_000))} ms total.`,
    ],
  };
}
