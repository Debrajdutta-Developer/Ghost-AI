import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudflareImageGenerator } from './cloudflare-image-generator.ts';

test('image provider stays disabled without credentials', () => {
  assert.equal(createCloudflareImageGenerator({}), undefined);
});

test('image provider rejects incomplete credentials', () => {
  assert.throws(() => createCloudflareImageGenerator({ accountId: 'a'.repeat(32) }));
});

test('image provider decodes a valid JPEG response', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
  const generator = createCloudflareImageGenerator({
    accountId: 'a'.repeat(32),
    apiToken: 'test-token',
    fetcher: async () => new Response(JSON.stringify({ success: true, result: { image: jpeg } }), { status: 200 }),
  });
  assert.ok(generator);
  const result = await generator.generate('A simple landscape', 4);
  assert.equal(result.length, 4);
});

test('image provider rejects non-image payloads', async () => {
  const generator = createCloudflareImageGenerator({
    accountId: 'a'.repeat(32),
    apiToken: 'test-token',
    fetcher: async () => new Response(JSON.stringify({ success: true, result: { image: Buffer.from('not an image').toString('base64') } }), { status: 200 }),
  });
  assert.ok(generator);
  await assert.rejects(() => generator.generate('test prompt', 4));
});
