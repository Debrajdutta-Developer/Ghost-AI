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

test('worker capabilities cannot include models outside the commercial registry', async () => {
  const { MediaModelRegistry } = await import('./media-model-registry.ts');
  const models = new MediaModelRegistry([{
    id: 'cleared-image-v1', mediaType: 'image', provider: 'self-hosted',
    revision: 'sha256:verified', commercialUseAllowed: true, licenseId: 'Apache-2.0',
    licenseEvidenceUrl: 'https://example.test/license', enabled: true,
  }]);
  assert.throws(() => parseMediaWorkerRegistry(JSON.stringify([{
    id: 'gpu-worker', token: 'x'.repeat(40), mediaTypes: ['image'],
    modelIds: ['uncleared-model'], maxConcurrentJobs: 1,
  }]), models), /worker_model_not_enabled/);
});
