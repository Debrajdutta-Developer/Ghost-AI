import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../../server';
import { loadServerConfig } from '../config/server-config';
import type { AIProvider, AIResearchRequest, AIResearchResponse } from './provider';

function makeProvider(onAnalyze: (request: AIResearchRequest) => void): AIProvider {
  return {
    providerName: 'mock-provider',
    async getStatus() {
      return { provider: 'mock-provider', model: 'mock-model', configured: true, sandboxMode: 'strict' };
    },
    async analyzeResearch(request) {
      onAnalyze(request);
      return {
        provider: 'mock-provider',
        model: 'mock-model',
        epistemicLabel: 'HYPOTHESIS_PROPOSAL',
        summary: 'Direct answer.',
        proposedStatements: [],
        falsificationCriteria: '',
        identifiedLimitations: [],
        generatedAt: new Date().toISOString(),
        responseKind: request.intent === 'QUESTION' || request.intent === 'GENERAL_CONVERSATION' || request.intent === 'CODING'
          ? 'conversation'
          : 'research',
        intent: request.intent,
      } satisfies AIResearchResponse;
    },
  };
}

async function withServer<T>(provider: AIProvider, run: (baseUrl: string) => Promise<T>): Promise<T> {
  const config = loadServerConfig({ GHOST_AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-key' });
  const app = createApiApp(config, provider);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    const { port } = server.address() as AddressInfo;
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('greeting returns deterministic conversational response without calling an AI provider', async () => {
  let providerCalls = 0;
  const provider = makeProvider(() => { providerCalls += 1; });

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskQuestion: 'hi' }),
    });
    const payload = await response.json() as AIResearchResponse;

    assert.equal(response.status, 200);
    assert.equal(payload.intent, 'GREETING');
    assert.equal(payload.responseKind, 'conversation');
    assert.match(payload.summary, /Hello! I’m GHOST AI/);
    assert.deepEqual(payload.proposedStatements, []);
    assert.equal(providerCalls, 0);
  });
});

test('ordinary questions are classified and returned as conversational responses', async () => {
  let receivedIntent: string | undefined;
  let receivedPersona: string | undefined;
  const provider = makeProvider((request) => { receivedIntent = request.intent; receivedPersona = request.persona; });

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'What is cache-oblivious transpose?',
        domain: 'computer_science_algorithms',
        mode: 'propose_hypothesis',
        contextSummary: '',
      }),
    });
    const payload = await response.json() as AIResearchResponse;

    assert.equal(response.status, 200);
    assert.equal(receivedIntent, 'QUESTION');
    assert.equal(receivedPersona, 'professor_tutor');
    assert.equal(payload.responseKind, 'conversation');
    assert.equal(payload.summary, 'Direct answer.');
  });
});


test('attachments are validated and forwarded to the provider', async () => {
  let receivedAttachments = 0;
  const provider = makeProvider((request) => {
    receivedAttachments = request.attachments?.length ?? 0;
  });

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'What is shown here?',
        domain: 'computer_science_algorithms',
        mode: 'propose_hypothesis',
        contextSummary: '',
        attachments: [{ name: 'diagram.png', mimeType: 'image/png', size: 4, data: 'iVBORw0KGgo=' }],
      }),
    });

    assert.equal(response.status, 200);
    assert.equal(receivedAttachments, 1);
  });
});

test('oversized attachments are rejected before provider execution', async () => {
  let providerCalls = 0;
  const provider = makeProvider(() => { providerCalls += 1; });

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'Analyze this file',
        domain: 'computer_science_algorithms',
        mode: 'propose_hypothesis',
        attachments: [{ name: 'large.bin', mimeType: 'application/octet-stream', size: 9 * 1024 * 1024, data: 'AAAA' }],
      }),
    });

    assert.equal(response.status, 400);
    assert.equal(providerCalls, 0);
  });
});


test('cybersecurity capability fails closed even when client sends an authorization-looking field', async () => {
  let providerCalls = 0;
  const provider = makeProvider(() => { providerCalls += 1; });

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'Perform a defensive cybersecurity audit',
        domain: 'computer_science_algorithms',
        mode: 'critique_evidence',
        cybersecurityAuthorizationRef: 'SEC-AUTH-VALID',
        authorized: true,
        tenantId: 'claimed-tenant',
      }),
    });

    const payload = await response.json() as { code?: string };
    assert.equal(response.status, 403);
    assert.equal(payload.code, 'CYBERSECURITY_ACCESS_RESTRICTED');
    assert.equal(providerCalls, 0);
  });
});

test('cybersecurity research domain is denied even with a non-cyber task intent', async () => {
  let providerCalls = 0;
  const provider = makeProvider(() => { providerCalls += 1; });

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'Explain this dataset',
        domain: 'cybersecurity_defense',
        mode: 'critique_evidence',
      }),
    });

    assert.equal(response.status, 403);
    assert.equal(providerCalls, 0);
  });
});
