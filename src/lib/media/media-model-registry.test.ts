import test from 'node:test';
import assert from 'node:assert/strict';
import { MediaModelRegistry, parseMediaModelRegistry } from './media-model-registry.ts';

const valid = {
  id: 'example-image-v1', mediaType: 'image', provider: 'self-hosted',
  revision: 'sha256:abc123', commercialUseAllowed: true,
  licenseId: 'Apache-2.0', licenseEvidenceUrl: 'https://example.test/license',
  enabled: true,
} as const;

test('only explicitly enabled commercial-cleared models are available', () => {
  const registry = new MediaModelRegistry([
    valid,
    { ...valid, id: 'noncommercial', commercialUseAllowed: false },
    { ...valid, id: 'disabled', enabled: false },
  ]);
  assert.equal(registry.getEnabled(valid.id, 'image')?.id, valid.id);
  assert.equal(registry.getEnabled(valid.id, 'video'), null);
  assert.equal(registry.getEnabled('noncommercial'), null);
  assert.equal(registry.getEnabled('disabled'), null);
});

test('rejects model registry entries without HTTPS license evidence', () => {
  assert.throws(() => new MediaModelRegistry([{ ...valid, licenseEvidenceUrl: 'http://example.test/license' }]), /invalid_media_model_registry/);
  assert.equal(parseMediaModelRegistry(undefined).listEnabled().length, 0);
});
