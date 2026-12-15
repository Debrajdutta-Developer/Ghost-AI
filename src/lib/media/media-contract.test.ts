import test from 'node:test';
import assert from 'node:assert/strict';
import { canTransitionMediaJob, validateMediaGenerationRequest } from './media-contract.ts';

const validRequest = {
  mediaType: 'image',
  prompt: 'A cinematic mountain landscape',
  modelId: 'flux.1-schnell',
  idempotencyKey: 'user-1234-request-5678',
  retention: 'temporary',
};

test('accepts a valid image job request', () => {
  const result = validateMediaGenerationRequest(validRequest);
  assert.equal(result.valid, true);
  if (result.valid) assert.equal(result.value.prompt, validRequest.prompt);
});

test('rejects unsupported media types and oversized prompts', () => {
  assert.deepEqual(
    validateMediaGenerationRequest({ ...validRequest, mediaType: 'animation' }),
    { valid: false, reason: 'unsupported_media_type' },
  );
  assert.deepEqual(
    validateMediaGenerationRequest({ ...validRequest, prompt: 'x'.repeat(4001) }),
    { valid: false, reason: 'invalid_prompt' },
  );
});

test('requires idempotency keys and valid retention policy', () => {
  assert.deepEqual(
    validateMediaGenerationRequest({ ...validRequest, idempotencyKey: 'short' }),
    { valid: false, reason: 'invalid_idempotency_key' },
  );
  assert.deepEqual(
    validateMediaGenerationRequest({ ...validRequest, retention: 'forever' }),
    { valid: false, reason: 'invalid_retention' },
  );
});

test('enforces media-specific duration and bounded dimensions', () => {
  assert.deepEqual(
    validateMediaGenerationRequest({ ...validRequest, mediaType: 'video', options: { durationSeconds: 21 } }),
    { valid: false, reason: 'invalid_duration' },
  );
  assert.deepEqual(
    validateMediaGenerationRequest({ ...validRequest, options: { width: 8192 } }),
    { valid: false, reason: 'invalid_dimensions' },
  );
});

test('allows only explicit non-terminal job transitions', () => {
  assert.equal(canTransitionMediaJob('queued', 'claimed'), true);
  assert.equal(canTransitionMediaJob('running', 'queued'), true);
  assert.equal(canTransitionMediaJob('succeeded', 'queued'), false);
  assert.equal(canTransitionMediaJob('failed', 'running'), false);
});
