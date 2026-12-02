import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createKnowledgeSourceSnapshot, validateCitationIntegrity, verifySourceContent, type KnowledgeSourceRecord } from './citation-integrity.ts';

const source: KnowledgeSourceRecord = {
  id: 'nist-ai-rmf',
  title: 'AI Risk Management Framework',
  locator: 'https://www.nist.gov/itl/ai-risk-management-framework',
  publisher: 'NIST',
  retrievedAt: '2026-12-02T00:00:00.000Z',
  contentSha256: 'a'.repeat(64),
  rightsBasis: 'Public government publication; reuse subject to source terms.',
};

test('accepts a citation whose source identity and provenance metadata are complete', () => {
  const report = validateCitationIntegrity(
    'The framework describes risk management practices [[source:nist-ai-rmf]].',
    [source],
  );
  assert.equal(report.status, 'grounded');
  assert.deepEqual(report.validatedSourceIds, ['nist-ai-rmf']);
  assert.deepEqual(report.unknownCitationIds, []);
});

test('rejects citations that refer to unknown source IDs', () => {
  const report = validateCitationIntegrity('Claim [[source:missing-paper]].', [source]);
  assert.equal(report.status, 'invalid');
  assert.deepEqual(report.unknownCitationIds, ['missing-paper']);
});

test('marks answers without citations as ungrounded', () => {
  const report = validateCitationIntegrity('A factual answer without references.', [source]);
  assert.equal(report.status, 'ungrounded');
});

test('marks incomplete provenance as partial rather than verified', () => {
  const incomplete = { ...source, rightsBasis: '', contentSha256: 'not-a-hash' };
  const report = validateCitationIntegrity('Claim [[source:nist-ai-rmf]].', [incomplete]);
  assert.equal(report.status, 'partial');
  assert.deepEqual(report.missingMetadata[0].fields, ['contentSha256', 'rightsBasis']);
});

test('detects malformed markers and duplicate source IDs', () => {
  const report = validateCitationIntegrity(
    'Claim [[source:nist-ai-rmf]] and malformed [[source:',
    [source, source],
  );
  assert.equal(report.status, 'invalid');
  assert.equal(report.malformedCitationCount, 1);
  assert.ok(report.missingMetadata[0].fields.includes('uniqueSourceId'));
});

test('does not treat reference integrity as proof of claim support', () => {
  const report = validateCitationIntegrity('Claim [[source:nist-ai-rmf]].', [source]);
  assert.ok(report.limitations.some((item) => item.includes('claim-level support')));
});


test('re-hashes the exact UTF-8 snapshot and detects content changes', () => {
  const content = 'GHOST AI verified source snapshot';
  const hash = createHash('sha256').update(content, 'utf8').digest('hex');
  const snapshot = { ...source, contentSha256: hash };
  assert.equal(verifySourceContent(snapshot, content).valid, true);
  assert.equal(verifySourceContent(snapshot, content + ' changed').valid, false);
});


test('creates a source snapshot with a hash of the exact captured content', () => {
  const snapshot = createKnowledgeSourceSnapshot({
    id: 'source-1',
    title: 'Example source',
    locator: 'https://example.org/report',
    publisher: 'Example Publisher',
    retrievedAt: '2026-12-02T00:00:00.000Z',
    rightsBasis: 'Licensed for research use',
    content: 'Captured source text',
  });
  assert.equal(snapshot.content, 'Captured source text');
  assert.equal(verifySourceContent(snapshot.record, snapshot.content).valid, true);
  assert.equal(snapshot.record.id, 'source-1');
});

test('rejects source snapshots without a rights basis or with unsafe locators', () => {
  assert.throws(() => createKnowledgeSourceSnapshot({
    id: 'source-2',
    title: 'Example',
    locator: 'http://example.org/report',
    retrievedAt: '2026-12-02T00:00:00.000Z',
    rightsBasis: 'Research permission',
    content: 'Captured text',
  }), /HTTPS/);
  assert.throws(() => createKnowledgeSourceSnapshot({
    id: 'source-3',
    title: 'Example',
    locator: 'https://example.org/report',
    retrievedAt: '2026-12-02T00:00:00.000Z',
    rightsBasis: ' ',
    content: 'Captured text',
  }), /rightsBasis/);
});


test('rejects unsafe source IDs, oversized metadata and UTF-8 payloads over 2 MB', () => {
  const base = {
    id: 'source-safe',
    title: 'Example source',
    locator: 'https://example.org/report',
    retrievedAt: '2026-12-02T00:00:00.000Z',
    rightsBasis: 'Reviewed research access policy.',
    content: 'Captured source text',
  };
  assert.throws(() => createKnowledgeSourceSnapshot({ ...base, id: 'not a safe id' }), /citation-safe/);
  assert.throws(() => createKnowledgeSourceSnapshot({ ...base, title: 'T'.repeat(241) }), /field length/);
  assert.throws(() => createKnowledgeSourceSnapshot({ ...base, content: '😀'.repeat(600_000) }), /UTF-8 byte limit/);
});
