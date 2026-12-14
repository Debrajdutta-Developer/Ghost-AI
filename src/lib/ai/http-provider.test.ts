import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpAIProvider } from './http-provider.ts';

test('HTTP provider retrieves weather first and passes timestamped context to AI', async () => {
  const originalFetch = globalThis.fetch;
  let analysisBody: Record<string, unknown> | undefined;
  const calls: string[] = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith('/api/live/weather?')) {
      return new Response(JSON.stringify({
        provider: 'open-meteo',
        retrievedAt: '2026-12-08T02:00:00.000Z',
        location: { name: 'Kolkata', admin1: 'West Bengal', country: 'India' },
        current: { temperature_2m: 27, relative_humidity_2m: 60 },
        current_units: { temperature_2m: '°C' },
        daily: { temperature_2m_max: [29], temperature_2m_min: [19] },
        daily_units: { temperature_2m_max: '°C' },
        attribution: 'Weather data by Open-Meteo (CC BY 4.0).',
      }), { status: 200 });
    }
    if (url === '/api/ai/analyze') {
      analysisBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        provider: 'freemodel', model: 'test-model',
        epistemicLabel: 'HYPOTHESIS_PROPOSAL',
        summary: 'Kolkata weather summary.',
        proposedStatements: [], falsificationCriteria: '',
        identifiedLimitations: [], generatedAt: '2026-12-08T02:00:01.000Z',
        responseKind: 'conversation',
      }), { status: 200 });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  globalThis.fetch = mockFetch;
  try {
    const provider = new HttpAIProvider('/api');
    const result = await provider.analyzeResearch({
      taskQuestion: 'What is the weather in Kolkata today?',
      domain: 'computer_science_algorithms',
      mode: 'propose_hypothesis',
      contextSummary: 'Earlier conversation context.',
    });
    assert.deepEqual(calls, ['/api/live/weather?city=Kolkata', '/api/ai/analyze']);
    assert.ok(String(analysisBody?.contextSummary).includes('LIVE WEATHER DATA'));
    assert.ok(String(analysisBody?.contextSummary).includes('temperature_2m'));
    assert.equal(result.liveData?.status, 'available');
    assert.equal(result.liveData?.location, 'Kolkata, West Bengal, India');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('HTTP provider reports unavailable live data without fabricating it', async () => {
  const originalFetch = globalThis.fetch;
  let analysisBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('/api/live/news?')) return new Response('{}', { status: 502 });
    if (String(input) === '/api/ai/analyze') {
      analysisBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        provider: 'freemodel', model: 'test-model',
        epistemicLabel: 'HYPOTHESIS_PROPOSAL',
        summary: 'Live news is unavailable right now.',
        proposedStatements: [], falsificationCriteria: '',
        identifiedLimitations: [], generatedAt: '2026-12-08T02:00:01.000Z',
        responseKind: 'conversation',
      }), { status: 200 });
    }
    throw new Error('Unexpected request');
  };
  try {
    const provider = new HttpAIProvider('/api');
    const result = await provider.analyzeResearch({
      taskQuestion: "Show me today's news",
      domain: 'computer_science_algorithms',
      mode: 'propose_hypothesis',
      contextSummary: '',
    });
    assert.equal(result.liveData?.status, 'unavailable');
    assert.ok(String(analysisBody?.contextSummary).includes('LIVE DATA REQUEST FAILED'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
