import test from 'node:test';
import assert from 'node:assert/strict';
import { getPluginCatalogEntry } from './catalog.ts';

test('Google ARTEMIS is catalogued as a local device-side integration candidate', () => {
  const entry = getPluginCatalogEntry('google-artemis');
  assert.ok(entry);
  assert.equal(entry.name, 'Google ARTEMIS');
  assert.equal(entry.category, 'integration');
  assert.equal(entry.sourceUrl, 'https://github.com/google/artemis');
  assert.equal(entry.license, 'Apache-2.0 (review third-party components separately)');
  assert.equal(entry.status, 'requires-operator-setup');
  assert.equal(entry.integration, 'adapter-candidate');
  assert.match(entry.description, /local MCP server/i);
  assert.match(entry.notes, /not a cloud model/i);
  assert.match(entry.notes, /authorized Android device or emulator/i);
  assert.match(entry.notes, /does not install or execute it/i);
});
