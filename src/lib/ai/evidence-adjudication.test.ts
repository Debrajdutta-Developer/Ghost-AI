import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEvidenceGraph } from './evidence-graph.ts';
import { adjudicateEvidence } from './evidence-adjudication.ts';
import type { KnowledgeSourceRecord } from './citation-integrity.ts';

const source: KnowledgeSourceRecord = {
  id: 'source-1',
  title: 'Test source',
  locator: 'https://example.com/source',
  retrievedAt: new Date().toISOString(),
  contentSha256: 'a'.repeat(64),
  rightsBasis: 'Test rights basis.',
};

test('adjudicates explicit provenance without claiming semantic truth', () => {
  const graph = buildEvidenceGraph(
    [
      { claimType: 'proposed', text: 'Supported claim [[source:source-1]]' },
      { claimType: 'proposed', text: 'Unresolved claim' },
      { claimType: 'counterargument', text: 'Counter evidence [[source:source-1]]' },
    ],
    [source],
  );

  const adjudication = adjudicateEvidence(graph, [source]);
  assert.equal(adjudication[0].verdict, 'supported');
  assert.equal(adjudication[1].verdict, 'unresolved');
  assert.equal(adjudication[2].verdict, 'contradicted');
  assert.equal(adjudication[0].confidence, 'medium');
});
