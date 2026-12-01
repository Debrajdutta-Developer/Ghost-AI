import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAuditAnchorFailure } from './audit-anchor-monitor.ts';

test('classifies anchor failures into bounded secret-free event codes', () => {
  assert.equal(classifyAuditAnchorFailure(new Error('audit_chain_verification_failed')), 'audit_chain_verification_failed');
  assert.equal(classifyAuditAnchorFailure(new Error('audit_anchor_http_503')), 'audit_anchor_http_error');
  assert.equal(classifyAuditAnchorFailure(new Error('audit_anchor_ack_too_large')), 'audit_anchor_ack_too_large');
  assert.equal(classifyAuditAnchorFailure(new Error('audit_anchor_ack_invalid_json')), 'audit_anchor_ack_invalid');
  assert.equal(classifyAuditAnchorFailure(new Error('audit_anchor_ack_mismatch')), 'audit_anchor_ack_mismatch');
  assert.equal(classifyAuditAnchorFailure(new Error('audit_anchor_requires_trusted_https_url')), 'audit_anchor_configuration_error');
  assert.equal(classifyAuditAnchorFailure(new TypeError('network details must not escape')), 'audit_anchor_network_error');
  assert.equal(classifyAuditAnchorFailure(new Error('token=secret-value')), 'audit_anchor_unknown_error');
});
