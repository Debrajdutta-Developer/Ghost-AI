import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLiveDataRequest } from './live-intelligence.ts';

test('detects weather requests in English and Bengali with location extraction', () => {
  assert.deepEqual(detectLiveDataRequest('What is the weather in Kolkata today?'), { kind: 'weather', city: 'Kolkata' });
  assert.deepEqual(detectLiveDataRequest('কলকাতার আবহাওয়া কেমন?'), { kind: 'weather', city: 'কলকাতা' });
  assert.deepEqual(detectLiveDataRequest('আজকের তাপমাত্রা কত?'), { kind: 'weather', city: 'Kolkata' });
});

test('detects news requests and chooses a bounded India query by default', () => {
  assert.deepEqual(detectLiveDataRequest("Show me today's news"), { kind: 'news', query: 'India' });
  assert.deepEqual(detectLiveDataRequest('Latest news about science'), { kind: 'news', query: 'science' });
  assert.deepEqual(detectLiveDataRequest('ভারতের আজকের খবর কী?'), { kind: 'news', query: 'India' });
});

test('does not classify unrelated questions as live data requests', () => {
  assert.equal(detectLiveDataRequest('Explain how photosynthesis works.'), null);
  assert.equal(detectLiveDataRequest('What is a Transformer model?'), null);
});
