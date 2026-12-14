import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEMANTIC_EVIDENCE_BENCHMARK,
  runSemanticEvidenceBenchmark,
} from './semantic-evidence-benchmark.ts';

test('benchmark computes confusion matrix and metrics from labelled verifier outputs', async () => {
  const report = await runSemanticEvidenceBenchmark({
    async assess({ source }) {
      const item = SEMANTIC_EVIDENCE_BENCHMARK.find((entry) => entry.id === source.id);
      assert.ok(item);
      return { relation: item.expected, confidence: 'medium', explanation: 'Test fixture output.' };
    },
  });
  assert.equal(report.total, 12);
  assert.equal(report.accuracy, 1);
  assert.equal(report.macroPrecision, 1);
  assert.equal(report.macroRecall, 1);
  assert.equal(report.labelStatus, 'provisional_requires_independent_human_review');
});

test('benchmark treats malformed or failed evaluator responses as insufficient', async () => {
  const report = await runSemanticEvidenceBenchmark({
    async assess() {
      throw new Error('Provider unavailable.');
    },
  });
  assert.equal(report.evaluated, 12);
  assert.equal(report.accuracy, 0.25);
  assert.equal(report.abstentionRate, 1);
  assert.equal(report.results.every((item) => item.predicted === 'insufficient'), true);
});
