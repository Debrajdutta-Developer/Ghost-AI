import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPluginScaffold } from './plugin-scaffold.ts';
import type { PluginManifest } from './plugin-manifest.ts';

test('builds a non-executable starter scaffold from a validated manifest', () => {
  const manifest: PluginManifest = {
    manifestVersion: 1, runtime: 'mcp', name: 'sample-utility',
    description: 'A sample utility plugin for safe starter projects.', version: '1.0.0',
    tools: [{ name: 'run-utility', description: 'Run a bounded utility operation.',
      inputSchema: { type: 'object', additionalProperties: false, properties: { value: { type: 'string', description: 'Input value.' } }, required: ['value'] } }],
  };
  const scaffold = buildPluginScaffold(manifest);
  assert.ok(scaffold.files['src/index.ts'].includes('server.registerTool'));
  assert.ok(scaffold.files['src/index.ts'].includes('TODO: implement'));
  assert.ok(scaffold.files['README.md'].includes('not an installed or trusted plugin'));
  assert.equal(JSON.parse(scaffold.files['plugin.manifest.json']).name, 'sample-utility');
});
