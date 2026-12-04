import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildEvidenceGraph } from './evidence-graph.ts';
import { verifyClaimEvidenceSemantically } from './semantic-evidence-verification.ts';
import { ProviderSemanticEvidenceVerifier } from './provider-semantic-evidence-verifier.ts';
import type { KnowledgeSourceRecord } from './citation-integrity.ts';

const sourceContent = 'The source states that water freezes at zero degrees Celsius.';
const record: KnowledgeSourceRecord = {
  id: 's1', title: 'Source', locator: 'https://example.com/a',
  retrievedAt: new Date().toISOString(), contentSha256: createHash('sha256').update(sourceContent).digest('hex'), rightsBasis: 'Authorized test content',
};
const snapshot = { record, content: sourceContent };

test('does not claim semantic verification when no verifier is configured', async () => {
  const graph = buildEvidenceGraph([{ claimType: 'proposed', text: 'Water freezes at 0 C [[source:s1]]' }], [record]);
  const report = await verifyClaimEvidenceSemantically(graph, [snapshot]);
  assert.equal(report.status, 'unavailable');
  assert.equal(report.claims[0].verdict, 'unresolved');
});

test('aggregates supporting and contradicting semantic assessments as mixed', async () => {
  const secondContent = 'Different evidence.';
  const second = { ...record, id: 's2', locator: 'https://example.com/b', contentSha256: createHash('sha256').update(secondContent).digest('hex') };
  const graph = buildEvidenceGraph([{ claimType: 'proposed', text: 'Claim [[source:s1]] [[source:s2]]' }], [record, second]);
  const report = await verifyClaimEvidenceSemantically(graph, [
    snapshot, { record: second, content: secondContent },
  ], {
    async assess({ source }) {
      return {
        relation: source.id === 's1' ? 'supports' : 'contradicts',
        confidence: 'medium',
        explanation: 'Test assessment.',
      };
    },
  });
  assert.equal(report.claims[0].verdict, 'mixed');
  assert.deepEqual(report.claims[0].supportingSourceIds, ['s1']);
  assert.deepEqual(report.claims[0].contradictingSourceIds, ['s2']);
});

test('fails closed when evaluator output is malformed', async () => {
  const graph = buildEvidenceGraph([{ claimType: 'proposed', text: 'Claim [[source:s1]]' }], [record]);
  const report = await verifyClaimEvidenceSemantically(graph, [snapshot], {
    async assess() { return { relation: 'certainly_true' as never, confidence: 'high', explanation: 'bad' }; },
  });
  assert.equal(report.claims[0].verdict, 'unresolved');
});

test('never sends a snapshot with a mismatched content hash to the verifier', async () => {
  const graph = buildEvidenceGraph([{ claimType: 'proposed', text: 'Claim [[source:s1]]' }], [record]);
  let called = false;
  const report = await verifyClaimEvidenceSemantically(
    graph,
    [{ record, content: 'tampered content' }],
    { async assess() { called = true; return { relation: 'supports', confidence: 'high', explanation: 'No.' }; } },
  );
  assert.equal(called, false);
  assert.equal(report.claims[0].verdict, 'unresolved');
});


test('bounds evaluator calls even when verifier ignores AbortSignal', async () => {
  const graph = buildEvidenceGraph([{ claimType: 'proposed', text: 'Claim [[source:s1]]' }], [record]);
  const started = Date.now();
  const report = await verifyClaimEvidenceSemantically(graph, [snapshot], {
    async assess() {
      return new Promise(() => undefined);
    },
  }, { timeoutMs: 10 });
  assert.equal(report.claims[0].verdict, 'unresolved');
  assert.equal(report.assessments[0].relation, 'insufficient');
  assert.ok(Date.now() - started < 500);
});


test('caps total semantic assessment calls and leaves remaining evidence unresolved', async () => {
  const records = Array.from({ length: 3 }, (_, index) => ({
    ...record, id: `s${index + 1}`, locator: `https://example.com/${index + 1}`,
  }));
  const graph = buildEvidenceGraph([{
    claimType: 'proposed',
    text: 'Claim [[source:s1]] [[source:s2]] [[source:s3]]',
  }], records);
  let calls = 0;
  const report = await verifyClaimEvidenceSemantically(
    graph,
    records.map((item) => ({ record: { ...item, contentSha256: createHash('sha256').update('Evidence passage.').digest('hex') }, content: 'Evidence passage.' })),
    {
      async assess() {
        calls += 1;
        return { relation: 'supports', confidence: 'low', explanation: 'Text match only.' };
      },
    },
    { maxAssessments: 1, totalTimeoutMs: 1_000 },
  );
  assert.equal(calls, 1);
  assert.equal(report.assessments.length, 3);
  assert.equal(report.claims[0].verdict, 'supported');
  assert.equal(report.claims[0].unresolvedSourceIds.length, 2);
});


test('provider adapter forwards only the bounded semantic assessment contract', async () => {
  let receivedClaim = '';
  const adapter = new ProviderSemanticEvidenceVerifier({
    providerName: 'mock',
    async getStatus() {
      return { provider: 'mock', model: 'mock', configured: true, sandboxMode: 'strict' };
    },
    async analyzeResearch() {
      throw new Error('Research generation must not be called for evidence assessment.');
    },
    async assessEvidence(input) {
      receivedClaim = input.claim;
      return { relation: 'supports', confidence: 'low', explanation: 'Scoped text comparison.' };
    },
  });
  const result = await adapter.assess({
    claim: 'A narrowly scoped claim.',
    claimType: 'proposed',
    source: { id: 's1', title: 'Source', content: 'Passage', sha256: 'a'.repeat(64) },
  });
  assert.equal(receivedClaim, 'A narrowly scoped claim.');
  assert.equal(result.relation, 'supports');
});
