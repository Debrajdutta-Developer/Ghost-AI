import type { EvidenceGraph } from './evidence-graph.ts';
import type { KnowledgeSourceRecord } from './citation-integrity.ts';

export type EvidenceVerdict = 'supported' | 'contradicted' | 'unresolved';

export interface EvidenceAdjudication {
  claimId: string;
  verdict: EvidenceVerdict;
  supportingSourceIds: string[];
  contradictingSourceIds: string[];
  citedSourceIds: string[];
  independentSourceCount: number;
  confidence: 'low' | 'medium' | 'high';
  rationale: string[];
}

/**
 * Deterministic provenance inventory only.
 * Citations and counterargument labels never establish semantic support or contradiction.
 * Semantic verdicts must come from a separately configured verifier and remain reviewable.
 */
export function adjudicateEvidence(
  graph: EvidenceGraph,
  sources: readonly KnowledgeSourceRecord[],
): EvidenceAdjudication[] {
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  return graph.claims.map((claim) => {
    const links = graph.links.filter((link) => link.claimId === claim.id);
    const citedSourceIds = [...new Set(links.map((link) => link.sourceId).filter((id) => sourceById.has(id)))];
    const independentSourceCount = new Set(citedSourceIds.map((id) => sourceById.get(id)?.locator ?? id)).size;
    return {
      claimId: claim.id,
      verdict: 'unresolved',
      supportingSourceIds: [],
      contradictingSourceIds: [],
      citedSourceIds,
      independentSourceCount,
      confidence: 'low',
      rationale: [
        citedSourceIds.length === 0
          ? 'No verified source citation is linked to this claim.'
          : 'Verified provenance links exist, but semantic support or contradiction has not been established.',
        'Citation presence, source count, and counterargument labels do not prove entailment or truth.',
      ],
    };
  });
}
