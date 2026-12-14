import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePluginManifest } from './plugin-manifest.ts';

const validManifest = {
  manifestVersion: 1,
  runtime: 'mcp',
  name: 'safe-weather',
  description: 'A plugin that reads public weather forecasts.',
  version: '1.0.0',
  tools: [{
    name: 'get-forecast',
    description: 'Read a public forecast for a named city.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: { city: { type: 'string', description: 'City name.' } },
      required: ['city'],
    },
  }],
};

test('accepts a bounded MCP plugin draft manifest', () => {
  const result = validatePluginManifest(validManifest);
  assert.equal(result.ok, true);
});

test('rejects non-MCP runtimes and unsafe open-ended schemas', () => {
  assert.equal(validatePluginManifest({ ...validManifest, runtime: 'node-eval' }).ok, false);
  const bad = structuredClone(validManifest);
  bad.tools[0].inputSchema.additionalProperties = true;
  assert.equal(validatePluginManifest(bad).ok, false);
});

test('rejects duplicate tool names', () => {
  const bad = structuredClone(validManifest);
  bad.tools.push(bad.tools[0]);
  assert.equal(validatePluginManifest(bad).ok, false);
});
