import type { KnowledgeSourceRecord } from './citation-integrity.ts';

export type EvidenceRelationship = 'supports' | 'contradicts' | 'mentions' | 'uncertain';

export interface EvidenceGraphClaim {
  id: string;
  text: string;
  claimType: 'proposed' | 'falsification' | 'limitation' | 'research_plan' | 'evidence_gap' | 'counterargument' | 'summary';
}

export interface EvidenceGraphEvidence {
  sourceId: string;
  title: string;
  locator: string;
  contentSha256: string;
}

export interface EvidenceGraphLink {
  claimId: string;
  sourceId: string;
  relationship: EvidenceRelationship;
  citationPresent: boolean;
}

export interface EvidenceGraph {
  claims: EvidenceGraphClaim[];
  evidence: EvidenceGraphEvidence[];
  links: EvidenceGraphLink[];
  unsupportedClaimIds: string[];
  contradictionCandidateSourceIds: string[];
  limitations: string[];
}

/**
 * Builds a deterministic provenance graph from model output and verified source
 * records. It does not infer semantic entailment or truth from citation syntax.
 */
export function buildEvidenceGraph(
  sections: ReadonlyArray<{
    claimType: EvidenceGraphClaim['claimType'];
    text: string;
  }>,
  sources: readonly KnowledgeSourceRecord[],
): EvidenceGraph {
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const claims: EvidenceGraphClaim[] = [];
  const links: EvidenceGraphLink[] = [];
  const unsupportedClaimIds: string[] = [];
  const contradictionCandidateSourceIds = new Set<string>();

  sections.forEach((section, index) => {
    const text = section.text.trim();
    if (!text) return;

    const claimId = `claim-${index + 1}`;
    claims.push({ id: claimId, text, claimType: section.claimType });

    const citedIds = [...text.matchAll(/\\[\\[source:([A-Za-z0-9._:-]{1,120})\\]\\]/g)]
      .map((match) => match[1])
      .filter((id, i, all) => all.indexOf(id) === i);

    if (citedIds.length === 0) {
      unsupportedClaimIds.push(claimId);
      return;
    }

    let linkedEvidenceCount = 0;
    for (const sourceId of citedIds) {
      if (!sourceById.has(sourceId)) continue;
      links.push({
        claimId,
        sourceId,
        relationship: 'mentions',
        citationPresent: true,
      });
      linkedEvidenceCount += 1;
    }

    if (linkedEvidenceCount === 0) {
      unsupportedClaimIds.push(claimId);
    }

    if (section.claimType === 'counterargument') {
      for (const sourceId of citedIds) {
        if (sourceById.has(sourceId)) contradictionCandidateSourceIds.add(sourceId);
      }
    }
  });

  return {
    claims,
    evidence: sources.map((source) => ({
      sourceId: source.id,
      title: source.title,
      locator: source.locator,
      contentSha256: source.contentSha256,
    })),
    links,
    unsupportedClaimIds,
    contradictionCandidateSourceIds: [...contradictionCandidateSourceIds],
    limitations: [
      'Graph edges are provenance relationships derived from explicit citations; they do not prove semantic entailment.',
      'Counterargument citations are marked as potential contradiction evidence, not as proven contradictions.',
      'Truth, source independence, and source quality require separate verification.',
    ],
  };
}
