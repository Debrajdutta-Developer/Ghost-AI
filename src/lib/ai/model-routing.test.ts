import test from 'node:test';
import assert from 'node:assert/strict';
import { routeModel } from './model-routing';

test('routine requests stay on the default tier', () => {
  const route = routeModel('What is a hash function?', 'QUESTION');
  assert.equal(route.tier, 'default');
  assert.equal(route.independentReview, false);
  assert.equal(route.fallbackTier, null);
});

test('complex research requests use advanced tier with default fallback', () => {
  const route = routeModel(
    'Give a rigorous multi-step comparison and benchmark design for two algorithms.',
    'RESEARCH',
  );
  assert.equal(route.tier, 'advanced');
  assert.equal(route.independentReview, true);
  assert.equal(route.fallbackTier, 'default');
});

test('verification automatically receives advanced routing', () => {
  const route = routeModel('Verify whether this theorem is actually proven.', 'VERIFICATION');
  assert.equal(route.tier, 'advanced');
  assert.equal(route.fallbackTier, 'default');
});
