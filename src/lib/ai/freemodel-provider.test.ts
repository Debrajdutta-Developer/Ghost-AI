import test from 'node:test';
import assert from 'node:assert/strict';
import { FreeModelProvider } from './freemodel-provider.ts';
import type { ServerConfig } from '../config/server-config.ts';
import type { AIResearchRequest } from './provider.ts';

const config: ServerConfig = {
  nodeEnv: 'test',
  port: 3000,
  aiProvider: 'freemodel',
  aiModel: 'gpt-6-luna',
  geminiApiKey: undefined,
  freeModelApiKey: 'fm_test_placeholder',
  minReplicationsForDiscovery: 2,
  sandboxMode: 'strict',
};

const request: AIResearchRequest = {
  taskQuestion: 'How can numerical stability be measured in this algorithm?',
  domain: 'mathematics_theoretical',
  mode: 'propose_hypothesis',
  contextSummary: 'A small synthetic benchmark is available.',
};

function okResponse() {
  return new Response(JSON.stringify({
    choices: [{
      message: {
        content: JSON.stringify({
          summary: 'A numerical stability analysis can compare bounded perturbations.',
          proposedStatements: ['Measure output sensitivity under bounded input changes.'],
          falsificationCriteria: 'Reject if the measured error exceeds the predefined tolerance.',
          identifiedLimitations: ['Synthetic benchmark results may not generalize.'],
        }),
      },
    }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

test('FreeModel provider sends an authenticated OpenAI-compatible request and parses the result', async () => {
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;
  const provider = new FreeModelProvider(config, async (input, init) => {
    capturedUrl = String(input);
    capturedInit = init;
    return okResponse();
  });

  const result = await provider.analyzeResearch(request);
  assert.equal(capturedUrl, 'https://freemodel.in/v1/chat/completions');
  assert.equal(new Headers(capturedInit?.headers).get('authorization'), 'Bearer fm_test_placeholder');
  assert.equal(result.provider, 'freemodel');
  assert.equal(result.epistemicLabel, 'HYPOTHESIS_PROPOSAL');
  assert.equal(result.proposedStatements.length, 1);
  assert.equal(result.identifiedLimitations.length, 1);
});

test('FreeModel provider reports unconfigured status and rejects missing API keys', async () => {
  const missingKeyConfig = { ...config, freeModelApiKey: undefined };
  const provider = new FreeModelProvider(missingKeyConfig, async () => okResponse());
  assert.equal((await provider.getStatus()).configured, false);
  await assert.rejects(() => provider.analyzeResearch(request), /API key is not configured/);
});

test('FreeModel provider maps authentication and rate-limit errors without exposing response bodies', async () => {
  const unauthorized = new FreeModelProvider(config, async () =>
    new Response('private upstream detail', { status: 401 }),
  );
  await assert.rejects(() => unauthorized.analyzeResearch(request), /HTTP 401/);

  const limited = new FreeModelProvider(config, async () =>
    new Response('private upstream detail', { status: 429 }),
  );
  await assert.rejects(() => limited.analyzeResearch(request), /HTTP 429/);
});

test('FreeModel provider rejects malformed model output', async () => {
  const malformed = new FreeModelProvider(config, async () =>
    new Response(JSON.stringify({
      choices: [{ message: { content: 'not JSON' } }],
    }), { status: 200 }),
  );
  await assert.rejects(() => malformed.analyzeResearch(request), /malformed structured JSON/);
});

test('FreeModel provider does not leak credentials in status output', async () => {
  const status = await new FreeModelProvider(config).getStatus();
  assert.equal(JSON.stringify(status).includes(config.freeModelApiKey), false);
});
