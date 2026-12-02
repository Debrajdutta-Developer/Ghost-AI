import test from 'node:test';
import assert from 'node:assert/strict';
import { runSourceRetrievalWorkflow, type KnowledgeRetrievalAdapter } from './source-retrieval-workflow.ts';

const locator = 'https://www.nist.gov/ai/rmf';

function adapterFor(content = 'NIST source snapshot'): KnowledgeRetrievalAdapter {
  return {
    async retrieve(requestedLocator, signal) {
      assert.equal(signal.aborted, false);
      return {
        id: 'nist-rmf',
        title: 'AI Risk Management Framework',
        locator: requestedLocator,
        publisher: 'NIST',
        retrievedAt: '2026-12-02T00:00:00.000Z',
        rightsBasis: 'Public-sector publication; adapter reviewed source terms.',
        content,
      };
    },
  };
}

test('runs retrieval, snapshot hashing and citation validation in one workflow', async () => {
  const result = await runSourceRetrievalWorkflow(
    'The framework is referenced here [[source:nist-rmf]].',
    [locator],
    { adapter: adapterFor(), allowedHosts: ['www.nist.gov'] },
  );
  assert.equal(result.snapshots.length, 1);
  assert.equal(result.citationReport.status, 'grounded');
  assert.deepEqual(result.contentIntegrity, [{ sourceId: 'nist-rmf', valid: true }]);
  assert.equal(result.snapshots[0].content, 'NIST source snapshot');
});

test('rejects hosts outside the exact allowlist before calling the adapter', async () => {
  let called = false;
  const adapter: KnowledgeRetrievalAdapter = {
    async retrieve() {
      called = true;
      throw new Error('must not be called');
    },
  };
  await assert.rejects(
    runSourceRetrievalWorkflow('Claim [[source:x]].', ['https://evil.example/doc'], {
      adapter,
      allowedHosts: ['www.nist.gov'],
    }),
    /allowlist/,
  );
  assert.equal(called, false);
});

test('rejects non-HTTPS, credential-bearing and IP-literal locators', async () => {
  const options = { adapter: adapterFor(), allowedHosts: ['www.nist.gov', '127.0.0.1'] };
  for (const unsafe of [
    'http://www.nist.gov/doc',
    'https://user:pass@www.nist.gov/doc',
    'https://127.0.0.1/private',
  ]) {
    await assert.rejects(
      runSourceRetrievalWorkflow('Claim.', [unsafe], options),
      /allowlist/,
    );
  }
});

test('rejects adapter locator substitution and oversized content', async () => {
  const substitution: KnowledgeRetrievalAdapter = {
    async retrieve() {
      return {
        id: 'source-1',
        title: 'Unexpected source',
        locator: 'https://other.example/doc',
        retrievedAt: '2026-12-02T00:00:00.000Z',
        rightsBasis: 'Licensed',
        content: 'content',
      };
    },
  };
  await assert.rejects(
    runSourceRetrievalWorkflow('Claim.', [locator], {
      adapter: substitution,
      allowedHosts: ['www.nist.gov'],
    }),
    /does not match/,
  );

  await assert.rejects(
    runSourceRetrievalWorkflow('Claim.', [locator], {
      adapter: adapterFor('12345'),
      allowedHosts: ['www.nist.gov'],
      maxContentBytes: 4,
    }),
    /content limit/,
  );
});

test('rejects duplicate locators and excessive source counts', async () => {
  const options = { adapter: adapterFor(), allowedHosts: ['www.nist.gov'] };
  await assert.rejects(
    runSourceRetrievalWorkflow('Claim.', [locator, locator], options),
    /Duplicate/,
  );
  await assert.rejects(
    runSourceRetrievalWorkflow('Claim.', Array.from({ length: 9 }, (_, i) => `https://www.nist.gov/${i}`), options),
    /maximum of 8/,
  );
});

test('surfaces missing and malformed citations instead of silently accepting them', async () => {
  const result = await runSourceRetrievalWorkflow(
    'Unsupported claim [[source:unknown]] and broken [[source:',
    [locator],
    { adapter: adapterFor(), allowedHosts: ['www.nist.gov'] },
  );
  assert.equal(result.citationReport.status, 'invalid');
  assert.deepEqual(result.citationReport.unknownCitationIds, ['unknown']);
  assert.equal(result.citationReport.malformedCitationCount, 1);
});


test('aborts and rejects adapters that exceed the configured timeout', async () => {
  let observedAbort = false;
  const slowAdapter: KnowledgeRetrievalAdapter = {
    async retrieve(_requestedLocator, signal) {
      await new Promise<void>((resolve) => {
        signal.addEventListener('abort', () => {
          observedAbort = true;
          resolve();
        }, { once: true });
      });
      throw new Error('adapter aborted');
    },
  };
  await assert.rejects(
    runSourceRetrievalWorkflow('Claim.', [locator], {
      adapter: slowAdapter,
      allowedHosts: ['www.nist.gov'],
      timeoutMs: 500,
    }),
    /timed out/,
  );
  assert.equal(observedAbort, true);
});
