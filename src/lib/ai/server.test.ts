import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../../server';
import { loadServerConfig } from '../config/server-config';
import type { AIProvider, AIResearchRequest, AIResearchResponse } from './provider';
import type { ApiDependencies } from '../../../server';
import type { KnowledgeRetrievalAdapter } from './source-retrieval-workflow.ts';
import type { SourceSnapshotRepository } from './postgres-source-snapshot-repository.ts';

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

async function withServer<T>(
  provider: AIProvider,
  run: (baseUrl: string) => Promise<T>,
  env: Record<string, string | undefined> = {},
  dependencies: ApiDependencies = {},
): Promise<T> {
  const config = loadServerConfig({ GHOST_AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-key', ...env });
  const app = createApiApp(config, provider, dependencies);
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


test('health reports the source snapshot database as connected when the repository health check succeeds', async () => {
  const provider = makeProvider(() => undefined);
  const sourceSnapshotRepository: SourceSnapshotRepository = {
    async persist() {
      throw new Error('not used');
    },
    async health() {},
    async close() {},
  };

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/health');
    const payload = await response.json() as {
      status: string;
      sourceSnapshotDatabase?: { configured: boolean; status: string };
    };
    assert.equal(response.status, 200);
    assert.equal(payload.status, 'ok');
    assert.deepEqual(payload.sourceSnapshotDatabase, { configured: true, status: 'connected' });
  }, {}, { sourceSnapshotRepository });
});

test('health returns 503 without exposing database credentials when the source snapshot database is unavailable', async () => {
  const provider = makeProvider(() => undefined);
  const sourceSnapshotRepository: SourceSnapshotRepository = {
    async persist() {
      throw new Error('not used');
    },
    async health() {
      throw new Error('postgres authentication failed: password=secret');
    },
    async close() {},
  };

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/health');
    const payload = await response.json() as Record<string, unknown>;
    const serialized = JSON.stringify(payload);
    assert.equal(response.status, 503);
    assert.equal(payload.status, 'degraded');
    assert.match(serialized, /unavailable/);
    assert.doesNotMatch(serialized, /secret|password/i);
  }, {}, { sourceSnapshotRepository });
});

test('health reports database as not configured without a repository', async () => {
  const provider = makeProvider(() => undefined);

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/health');
    const payload = await response.json() as {
      status: string;
      sourceSnapshotDatabase?: { configured: boolean; status: string };
    };
    assert.equal(response.status, 200);
    assert.equal(payload.status, 'ok');
    assert.deepEqual(payload.sourceSnapshotDatabase, { configured: false, status: 'not_configured' });
  });
});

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
        attachments: [{ name: 'diagram.png', mimeType: 'image/png', size: 8, data: 'iVBORw0KGgo=' }],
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


const institutionalEnv = {
  GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://id.example.test/introspect',
  GHOST_INSTITUTIONAL_CLIENT_ID: 'test-client',
  GHOST_INSTITUTIONAL_CLIENT_SECRET: 'test-secret',
  GHOST_INSTITUTIONAL_ISSUER: 'https://id.example.test/',
  GHOST_INSTITUTIONAL_AUDIENCE: 'ghost-ai-api',
  GHOST_INSTITUTIONAL_TENANT_ALLOWLIST: 'tenant-a',
  GHOST_INSTITUTIONAL_AUDIT_URL: 'https://audit.example.test/events',
  GHOST_INSTITUTIONAL_AUDIT_TOKEN: 'audit-test-token',
};

test('institutional identity introspection permits only a verified tenant and forwards protected work', async () => {
  let providerCalls = 0;
  let receivedDomain: string | undefined;
  let receivedIntent: string | undefined;
  let receivedPersona: string | undefined;
  const provider = makeProvider((request) => {
    providerCalls += 1;
    receivedDomain = request.domain;
    receivedIntent = request.intent;
    receivedPersona = request.persona;
  });
  const now = Math.floor(Date.now() / 1000);
  const auditEvents: Array<{ outcome: string; reasonCode: string }> = [];
  const dependencies: ApiDependencies = {
    introspectionFetch: async () => new Response(JSON.stringify({
      active: true,
      sub: 'institutional-user-1',
      iss: 'https://id.example.test/',
      aud: 'ghost-ai-api',
      exp: now + 300,
      iat: now - 30,
      tenant_id: 'tenant-a',
      scope: 'ghost:cybersecurity:read',
      jti: 'test-token-id',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    auditSink: (event) => { auditEvents.push({ outcome: event.outcome, reasonCode: event.reasonCode }); },
  };

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer trusted-test-token' },
      body: JSON.stringify({
        taskQuestion: 'Analyze endpoint security telemetry',
        domain: 'cybersecurity_defense',
        mode: 'critique_evidence',
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(providerCalls, 1);
    assert.equal(receivedDomain, 'cybersecurity_defense');
    assert.equal(receivedIntent, 'CYBERSECURITY_DEFENSE');
    assert.equal(receivedPersona, 'cybersecurity_research');
    assert.equal(auditEvents[0]?.outcome, 'allowed');
  }, institutionalEnv, dependencies);
});

test('institutional identity rejects a tenant outside the server allowlist before provider execution', async () => {
  let providerCalls = 0;
  const provider = makeProvider(() => { providerCalls += 1; });
  const now = Math.floor(Date.now() / 1000);
  const dependencies: ApiDependencies = {
    introspectionFetch: async () => new Response(JSON.stringify({
      active: true,
      sub: 'institutional-user-2',
      iss: 'https://id.example.test/',
      aud: 'ghost-ai-api',
      exp: now + 300,
      iat: now - 30,
      tenant_id: 'tenant-not-allowed',
      scope: 'ghost:cybersecurity:read',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    auditSink: () => undefined,
  };

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer trusted-test-token' },
      body: JSON.stringify({
        taskQuestion: 'Analyze endpoint security telemetry',
        domain: 'cybersecurity_defense',
        mode: 'critique_evidence',
      }),
    });
    assert.equal(response.status, 403);
    assert.equal(providerCalls, 0);
  }, institutionalEnv, dependencies);
});


test('research analysis can retrieve allowlisted sources, pass snapshots to the model and validate citations', async () => {
  let receivedContext = '';
  const provider = makeProvider((request) => { receivedContext = request.contextSummary; });
  const retrievalAdapter: KnowledgeRetrievalAdapter = {
    async retrieve(locator) {
      return {
        id: 'source-nist-1',
        title: 'NIST Research Note',
        locator,
        publisher: 'NIST',
        retrievedAt: new Date().toISOString(),
        rightsBasis: 'Test-only reviewed source policy; no redistribution.',
        content: 'A captured research passage for the model context.',
      };
    },
  };

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'Summarize this research source',
        domain: 'ai_ml',
        mode: 'critique_evidence',
        contextSummary: 'Existing research notes.',
        sourceLocators: ['https://www.nist.gov/ai/rmf'],
      }),
    });
    const payload = await response.json() as {
      sourceEvidence?: {
        sources: Array<{ id: string; contentSha256: string }>;
        citationIntegrity: { status: string; unknownCitationIds: string[] };
        contentIntegrity: Array<{ sourceId: string; valid: boolean }>;
      };
    };
    assert.equal(response.status, 200);
    assert.match(receivedContext, /A captured research passage/);
    assert.match(receivedContext, /\[\[source:source-nist-1\]\]/);
    assert.equal(payload.sourceEvidence?.sources[0]?.id, 'source-nist-1');
    assert.match(payload.sourceEvidence?.sources[0]?.contentSha256 ?? '', /^[a-f0-9]{64}$/);
    assert.equal(payload.sourceEvidence?.citationIntegrity.status, 'ungrounded');
    assert.deepEqual(payload.sourceEvidence?.contentIntegrity, [{ sourceId: 'source-nist-1', valid: true }]);
  }, {
    GHOST_SOURCE_ALLOWED_HOSTS: 'www.nist.gov',
    GHOST_SOURCE_RIGHTS_BASIS: 'Test-only reviewed source policy; no redistribution.',
  }, { retrievalAdapter });
});

test('persisted source snapshots are recorded before the response is returned', async () => {
  const persisted: Array<{ sourceId: string; version: number; expiresAt: string }> = [];
  const sourceSnapshotRepository: SourceSnapshotRepository = {
    async persist(snapshot, expiresAt) {
      const version = persisted.filter((item) => item.sourceId === snapshot.record.id).length + 1;
      persisted.push({ sourceId: snapshot.record.id, version, expiresAt });
      return {
        sourceId: snapshot.record.id,
        version,
        retrievedAt: snapshot.record.retrievedAt,
        expiresAt,
        contentSha256: snapshot.record.contentSha256,
      };
    },
    async health() {},
    async close() {},
  };
  const provider = makeProvider(() => undefined);
  const retrievalAdapter: KnowledgeRetrievalAdapter = {
    async retrieve(locator) {
      return {
        id: 'source-persist-1',
        title: 'Persistent test source',
        locator,
        retrievedAt: new Date().toISOString(),
        rightsBasis: 'Test-only reviewed source policy.',
        content: 'Persist this exact source snapshot.',
      };
    },
  };

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'Research this source',
        domain: 'ai_ml',
        mode: 'critique_evidence',
        sourceLocators: ['https://www.nist.gov/ai/rmf'],
      }),
    });
    const payload = await response.json() as {
      sourceEvidence?: {
        persistence?: {
          status: string;
          snapshots: Array<{ sourceId: string; version: number; expiresAt: string }>;
        };
      };
    };
    assert.equal(response.status, 200);
    assert.equal(payload.sourceEvidence?.persistence?.status, 'persisted');
    assert.equal(payload.sourceEvidence?.persistence?.snapshots[0]?.version, 1);
    assert.equal(persisted.length, 1);
    assert.ok(Date.parse(persisted[0].expiresAt) > Date.now() + 28 * 86_400_000);
  }, {
    GHOST_SOURCE_ALLOWED_HOSTS: 'www.nist.gov',
    GHOST_SOURCE_RIGHTS_BASIS: 'Test-only reviewed source policy.',
    GHOST_SOURCE_SNAPSHOT_RETENTION_DAYS: '30',
  }, { retrievalAdapter, sourceSnapshotRepository });
});

test('source retrieval request fails closed when no live adapter is configured', async () => {
  const provider = makeProvider(() => undefined);
  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'Research this source',
        domain: 'ai_ml',
        mode: 'critique_evidence',
        sourceLocators: ['https://www.nist.gov/ai/rmf'],
      }),
    });
    assert.equal(response.status, 503);
  });
});

test('source retrieval rejects malformed and excessive locator lists before provider execution', async () => {
  let providerCalls = 0;
  const provider = makeProvider(() => { providerCalls += 1; });
  await withServer(provider, async (baseUrl) => {
    for (const sourceLocators of ['https://www.nist.gov', Array.from({ length: 9 }, (_, i) => `https://www.nist.gov/${i}`)]) {
      const response = await fetch(baseUrl + '/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskQuestion: 'Research this source',
          domain: 'ai_ml',
          mode: 'critique_evidence',
          sourceLocators,
        }),
      });
      assert.equal(response.status, 400);
    }
    assert.equal(providerCalls, 0);
  });
});


test('research questions automatically discover web results and retrieve only exact allowlisted hosts', async () => {
  let receivedContext = '';
  let searchCalls = 0;
  const searchHosts: string[] = [];
  let retrievalCalls = 0;
  const provider = makeProvider((request) => { receivedContext = request.contextSummary; });
  const retrievalAdapter: KnowledgeRetrievalAdapter = {
    async retrieve(locator) {
      retrievalCalls += 1;
      return {
        id: 'auto-nist-source',
        title: 'NIST AI Risk Management Framework',
        locator,
        publisher: 'NIST',
        retrievedAt: new Date().toISOString(),
        rightsBasis: 'Test-only reviewed public source policy.',
        content: 'The framework describes governance, mapping, measurement and management.',
      };
    },
  };
  const dependencies: ApiDependencies = {
    retrievalAdapter,
    searchDiscoveryEnabled: true,
    searchFetch: async (input) => {
      searchCalls += 1;
      const url = new URL(String(input));
      searchHosts.push(url.hostname);
      assert.match(url.searchParams.get('search') ?? url.searchParams.get('query.bibliographic') ?? url.searchParams.get('q') ?? '', /NIST AI risk management/i);
      if (url.hostname === 'api.openalex.org') {
        return new Response(JSON.stringify({ results: [{
          title: 'NIST AI RMF',
          id: 'https://www.nist.gov/itl/ai-risk-management-framework',
          publication_date: '2025-01-01',
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.hostname === 'api.crossref.org') {
        return new Response(JSON.stringify({ message: { items: [{
          title: ['Unapproved source'],
          DOI: '10.1234/unapproved',
          publisher: 'Example publisher',
        }] } }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({ pages: [{
        key: 'Unapproved_reference',
        title: 'Unapproved reference',
        description: 'Not allowlisted.',
      }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  };

  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'Research the NIST AI risk management framework',
        domain: 'ai_ml',
        mode: 'critique_evidence',
      }),
    });
    const payload = await response.json() as {
      sourceEvidence?: {
        sources: Array<{ id: string }>;
        searchDiscovery: { status: string; autoSelectedCount: number; results: Array<{ url: string }> };
      };
    };
    assert.equal(response.status, 200);
    assert.equal(searchCalls, 3);
    assert.deepEqual(searchHosts.sort(), ['api.crossref.org', 'api.openalex.org', 'en.wikipedia.org']);
    assert.equal(retrievalCalls, 1);
    assert.equal(payload.sourceEvidence?.searchDiscovery.status, 'completed');
    assert.equal(payload.sourceEvidence?.searchDiscovery.results.length, 3);
    assert.equal(payload.sourceEvidence?.searchDiscovery.autoSelectedCount, 1);
    assert.equal(payload.sourceEvidence?.sources[0]?.id, 'auto-nist-source');
    assert.match(receivedContext, /governance, mapping, measurement and management/);
  }, {
    GHOST_SOURCE_ALLOWED_HOSTS: 'www.nist.gov',
    GHOST_SOURCE_RIGHTS_BASIS: 'Test-only reviewed public source policy.',
  }, dependencies);
});

test('automatic web discovery does not run for ordinary conversation', async () => {
  let searchCalls = 0;
  const provider = makeProvider(() => undefined);
  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskQuestion: 'How are you?',
        domain: 'ai_ml',
        mode: 'propose_hypothesis',
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(searchCalls, 0);
  }, { BRAVE_SEARCH_API_KEY: 'brave-test-key' }, {
    searchFetch: async () => { searchCalls += 1; return new Response('{}'); },
  });
});


test('API responses include baseline security headers', async () => {
  const provider = makeProvider(() => undefined);
  await withServer(provider, async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/health');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.match(response.headers.get('content-security-policy') ?? '', /default-src 'self'/);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.get('x-powered-by'), null);
  });
});

test('analysis endpoint applies a dedicated per-IP rate limit', async () => {
  const provider = makeProvider(() => undefined);
  await withServer(provider, async (baseUrl) => {
    let lastStatus = 0;
    for (let index = 0; index < 9; index += 1) {
      const response = await fetch(baseUrl + '/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskQuestion: 'hi' }),
      });
      lastStatus = response.status;
    }
    assert.equal(lastStatus, 429);
  });
});
