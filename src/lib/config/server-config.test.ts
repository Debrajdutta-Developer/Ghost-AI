import test from 'node:test';
import assert from 'node:assert/strict';
import { loadServerConfig } from './server-config.ts';

test('defaults to Gemini to preserve existing deployments', () => {
  const config = loadServerConfig({});
  assert.equal(config.aiProvider, 'gemini');
  assert.equal(config.aiModel, 'gemini-4-hydrogen');
  assert.equal(config.freeModelApiKey, undefined);
});

test('selects FreeModel and reads only its server-side key', () => {
  const config = loadServerConfig({
    GHOST_AI_PROVIDER: 'freemodel',
    GHOST_AI_MODEL: 'gpt-6-luna',
    FREEMODEL_API_KEY: 'fm_test_placeholder',
  });
  assert.equal(config.aiProvider, 'freemodel');
  assert.equal(config.aiModel, 'gpt-6-luna');
  assert.equal(config.freeModelApiKey, 'fm_test_placeholder');
  assert.equal(config.geminiApiKey, undefined);
});

test('rejects unsupported provider names', () => {
  assert.throws(
    () => loadServerConfig({ GHOST_AI_PROVIDER: 'unknown-provider' }),
    /GHOST_AI_PROVIDER must be either/,
  );
});

test('ignores documented placeholder credentials', () => {
  const config = loadServerConfig({
    GHOST_AI_PROVIDER: 'freemodel',
    FREEMODEL_API_KEY: 'YOUR_FREEMODEL_API_KEY',
  });
  assert.equal(config.freeModelApiKey, undefined);
});
