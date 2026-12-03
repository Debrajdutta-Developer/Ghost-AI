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
 * Deterministic adjudication of provenance structure only.
 * It does not perform semantic entailment, source-quality scoring, or truth inference.
 */
export function adjudicateEvidence(
  graph: EvidenceGraph,
  sources: readonly KnowledgeSourceRecord[],
): EvidenceAdjudication[] {
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const result: EvidenceAdjudication[] = [];

  for (const claim of graph.claims) {
    const links = graph.links.filter((link) => link.claimId === claim.id);
    const citedSourceIds = [...new Set(links.map((link) => link.sourceId).filter((id) => sourceById.has(id)))];
    const counterargument = claim.claimType === 'counterargument';
    const supportingSourceIds = counterargument ? [] : citedSourceIds;
    const contradictingSourceIds = counterargument ? citedSourceIds : [];

    let verdict: EvidenceVerdict = 'unresolved';
    if (supportingSourceIds.length > 0 && contradictingSourceIds.length === 0) verdict = 'supported';
    if (counterargument && contradictingSourceIds.length > 0) verdict = 'contradicted';

    const independentSourceCount = new Set(
      citedSourceIds.map((id) => sourceById.get(id)?.locator ?? id),
    ).size;

    const confidence = independentSourceCount >= 2 ? 'high' : independentSourceCount === 1 ? 'medium' : 'low';

    result.push({
      claimId: claim.id,
      verdict,
      supportingSourceIds,
      contradictingSourceIds,
      citedSourceIds,
      independentSourceCount,
      confidence,
      rationale: [
        citedSourceIds.length === 0 ? 'No verified source citation is linked to this claim.' : 'Verdict is based on explicit provenance links only.',
        'This adjudicator does not establish semantic entailment, source reliability, or truth.',
      ],
    });
  }

  return result;
}
