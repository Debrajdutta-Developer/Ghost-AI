import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSeedConversations,
  deriveConversationTitle,
  formatAIResponseAsMarkdown,
  loadStoredConversations,
  saveStoredConversations,
} from './chat-service';

test('deriveConversationTitle trims whitespace and truncates long prompts cleanly', () => {
  assert.equal(deriveConversationTitle('   '), 'Untitled investigation');
  assert.equal(deriveConversationTitle('Compare ZNE scaling'), 'Compare ZNE scaling');
  const longPrompt =
    'Investigate whether recursive cache-oblivious transposition reduces L1 cache misses on 64KB caches';
  const title = deriveConversationTitle(longPrompt);
  assert.ok(title.length <= 54);
  assert.ok(title.endsWith('...'));
});

test('formatAIResponseAsMarkdown preserves epistemic label, statements, falsification, and limitations', () => {
  const md = formatAIResponseAsMarkdown({
    provider: 'freemodel',
    model: 'gpt-6-luna',
    epistemicLabel: 'HYPOTHESIS_PROPOSAL',
    summary: 'Unverified hypothesis separating baseline measurements from predictions.',
    proposedStatements: ['Statement A', 'Statement B'],
    falsificationCriteria: 'Refuted if delta < 10%.',
    identifiedLimitations: ['Simulator only.'],
    generatedAt: '2026-11-29T00:00:00.000Z',
  });

  assert.ok(md.includes('### Proposed Hypotheses (Unverified)'));
  assert.ok(md.includes('- Statement A'));
  assert.ok(md.includes('#### Falsification Criteria'));
  assert.ok(md.includes('- Simulator only.'));
});

test('loadStoredConversations falls back safely to deterministic seed conversations', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  const initial = loadStoredConversations(mockStorage);
  assert.equal(initial.length, createSeedConversations().length);

  saveStoredConversations([initial[0]], mockStorage);
  const reloaded = loadStoredConversations(mockStorage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].id, initial[0].id);

  // Corrupted JSON falls back cleanly without throwing
  mockStorage.setItem('ghost-ai-conversations-v1', '{invalid-json');
  const recovered = loadStoredConversations(mockStorage);
  assert.equal(recovered.length, createSeedConversations().length);
});


test('formatAIResponseAsMarkdown renders conversational replies without research scaffolding', () => {
  const md = formatAIResponseAsMarkdown({
    provider: 'ghost-ai',
    model: 'intent-router',
    epistemicLabel: 'HYPOTHESIS_PROPOSAL',
    summary: 'Hello! I’m GHOST AI. What would you like to explore today?',
    proposedStatements: [],
    falsificationCriteria: '',
    identifiedLimitations: [],
    generatedAt: '2026-11-29T00:00:00.000Z',
    responseKind: 'conversation',
    intent: 'GREETING',
  });

  assert.equal(md, 'Hello! I’m GHOST AI. What would you like to explore today?');
  assert.ok(!md.includes('Proposed Hypotheses'));
});


test('chat formatter displays independent teacher review and its human-verification caveat', () => {
  const md = formatAIResponseAsMarkdown({
    provider: 'freemodel',
    model: 'gpt-6.2-astra',
    epistemicLabel: 'HYPOTHESIS_PROPOSAL',
    summary: 'Primary model summary.',
    proposedStatements: ['Primary statement'],
    falsificationCriteria: 'Test with measured data.',
    identifiedLimitations: ['No hardware run yet.'],
    generatedAt: '2026-11-30T00:00:00.000Z',
    teacherReview: {
      status: 'completed',
      model: 'claude-haiku-5-5',
      summary: 'Independent reviewer requests a hardware measurement.',
      proposedStatements: ['Reviewer statement'],
      identifiedLimitations: ['Only simulation results supplied.'],
      disagreementNotes: ['Primary-only statement requires review: Primary statement'],
      interpretation: 'Independent model opinion only; human verification is required.',
    },
  });

  assert.ok(md.includes('#### Independent Second Opinion'));
  assert.ok(md.includes('claude-haiku-5-5'));
  assert.ok(md.includes('Differences requiring human review'));
  assert.ok(md.includes('human verification is required'));
});

test('chat formatter includes live-data provenance and safe publisher links', () => {
  const md = formatAIResponseAsMarkdown({
    provider: 'freemodel',
    model: 'claude-haiku-5.5',
    epistemicLabel: 'HYPOTHESIS_PROPOSAL',
    summary: 'Here are the latest retrieved headlines.',
    proposedStatements: [],
    falsificationCriteria: '',
    identifiedLimitations: [],
    generatedAt: '2026-12-08T00:00:00.000Z',
    responseKind: 'conversation',
    liveData: {
      kind: 'news',
      status: 'available',
      provider: 'GDELT DOC 2.0',
      retrievedAt: '2026-12-08T00:00:00.000Z',
      sources: [{ title: 'Example headline', url: 'https://example.org/news/1' }],
      note: 'Headlines are discovery leads.',
    },
  });
  assert.ok(md.includes('#### Live information'));
  assert.ok(md.includes('[Example headline](https://example.org/news/1)'));
  assert.ok(md.includes('GDELT DOC 2.0'));
});

test('chat formatter clearly marks unavailable live data', () => {
  const md = formatAIResponseAsMarkdown({
    provider: 'freemodel',
    model: 'claude-haiku-5.5',
    epistemicLabel: 'HYPOTHESIS_PROPOSAL',
    summary: 'I cannot verify current conditions.',
    proposedStatements: [],
    falsificationCriteria: '',
    identifiedLimitations: [],
    generatedAt: '2026-12-08T00:00:00.000Z',
    responseKind: 'conversation',
    liveData: { kind: 'weather', status: 'unavailable', note: 'Live weather is unavailable.' },
  });
  assert.ok(md.includes('Live weather is unavailable.'));
});

test('stores authenticated users conversations under isolated account-specific keys', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
  const userA = createSeedConversations().slice(0, 1);
  const userB = createSeedConversations().slice(1, 2);

  saveStoredConversations(userA, storage, 'neon-user-a');
  saveStoredConversations(userB, storage, 'neon-user-b');

  assert.equal(loadStoredConversations(storage, 'neon-user-a')[0].id, userA[0].id);
  assert.equal(loadStoredConversations(storage, 'neon-user-b')[0].id, userB[0].id);
  assert.equal(map.has('ghost-ai-conversations-v1:neon-user-a'), true);
  assert.equal(map.has('ghost-ai-conversations-v1:neon-user-b'), true);
});
