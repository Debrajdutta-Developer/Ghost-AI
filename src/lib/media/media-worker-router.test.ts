import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMediaWorkerRegistry } from './media-worker-router.ts';

test('worker registry rejects weak credentials and duplicate identities', () => {
  assert.throws(() => parseMediaWorkerRegistry('[{"id":"gpu-1","token":"short","mediaTypes":["image"],"modelIds":["flux.1-schnell"]}]'), /invalid_media_worker_registry/);
  assert.throws(() => parseMediaWorkerRegistry(JSON.stringify([
    { id: 'gpu-1', token: 'a'.repeat(40), mediaTypes: ['image'], modelIds: ['flux.1-schnell'], maxConcurrentJobs: 2 },
    { id: 'gpu-1', token: 'b'.repeat(40), mediaTypes: ['image'], modelIds: ['flux.1-schnell'], maxConcurrentJobs: 1 },
  ])), /invalid_media_worker_registry/);
});

test('worker registry parses trusted capabilities from server configuration', () => {
  const workers = parseMediaWorkerRegistry(JSON.stringify([
    { id: 'gpu-image-1', token: 'a'.repeat(40), mediaTypes: ['image'], modelIds: ['flux.1-schnell'], maxConcurrentJobs: 2 },
  ]));
  assert.equal(workers.length, 1);
  assert.deepEqual(workers[0].mediaTypes, ['image']);
});
