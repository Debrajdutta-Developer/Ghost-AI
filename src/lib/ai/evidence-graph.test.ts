import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEvidenceGraph } from './evidence-graph.ts';
import type { KnowledgeSourceRecord } from './citation-integrity.ts';

const source: KnowledgeSourceRecord = {
  id: 'source-1',
  title: 'Test source',
  locator: 'https://example.com/source',
  retrievedAt: new Date().toISOString(),
  contentSha256: 'a'.repeat(64),
  rightsBasis: 'Test rights basis.',
};

test('builds claim-to-evidence provenance links', () => {
  const graph = buildEvidenceGraph(
    [
      { claimType: 'proposed', text: 'Claim A [[source:source-1]]' },
      { claimType: 'proposed', text: 'Claim B without evidence' },
      { claimType: 'counterargument', text: 'Counterargument [[source:source-1]]' },
    ],
    [source],
  );

  assert.equal(graph.claims.length, 3);
  assert.equal(graph.links.length, 2);
  assert.deepEqual(graph.unsupportedClaimIds, ['claim-2']);
  assert.deepEqual(graph.contradictionCandidateSourceIds, ['source-1']);
  assert.equal(graph.links[0].relationship, 'mentions');
});

test('ignores unknown citation IDs instead of inventing evidence', () => {
  const graph = buildEvidenceGraph(
    [{ claimType: 'proposed', text: 'Claim [[source:missing]]' }],
    [source],
  );

  assert.equal(graph.links.length, 0);
  assert.deepEqual(graph.unsupportedClaimIds, ['claim-1']);
  assert.equal(graph.evidence.length, 1);
});
