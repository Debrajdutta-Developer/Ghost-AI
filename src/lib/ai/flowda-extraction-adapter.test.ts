import test from 'node:test';
import assert from 'node:assert/strict';
import { FlowdaExtractionAdapter } from './flowda-extraction-adapter.ts';

test('Flowda adapter submits approved URL for Markdown extraction and returns source provenance', async () => {
  let requestBody: Record<string, unknown> | undefined;
  const adapter = new FlowdaExtractionAdapter('test-flowda-key', 'Public source access reviewed for extraction.', async (input, init) => {
    assert.equal(String(input), 'https://openapi.flowda.ai/v1/extract');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-flowda-key');
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ data: { title: 'Example page', markdown: '# Example\\nVerified content.' } }), { status: 200 });
  });
  const source = await adapter.retrieve('https://docs.example.org/page', new AbortController().signal);
  assert.deepEqual(requestBody, { url: 'https://docs.example.org/page', formats: ['markdown'] });
  assert.equal(source.title, 'Example page');
  assert.match(source.content, /Verified content/);
  assert.equal(source.publisher, 'docs.example.org');
  assert.match(source.id, /^flowda-/);
});

test('Flowda adapter rejects missing Markdown and unsafe URL forms', async () => {
  const adapter = new FlowdaExtractionAdapter('key', 'Reviewed public access basis.', async () =>
    new Response(JSON.stringify({ data: { text: 'not markdown field' } }), { status: 200 }));
  await assert.rejects(() => adapter.retrieve('http://docs.example.org/page', new AbortController().signal));
  await assert.rejects(() => adapter.retrieve('https://docs.example.org/page', new AbortController().signal), /Markdown/);
});
