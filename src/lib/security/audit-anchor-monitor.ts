export type AuditAnchorFailureCode =
  | 'audit_chain_verification_failed'
  | 'audit_anchor_configuration_error'
  | 'audit_anchor_timeout'
  | 'audit_anchor_http_error'
  | 'audit_anchor_ack_too_large'
  | 'audit_anchor_ack_invalid'
  | 'audit_anchor_ack_mismatch'
  | 'audit_anchor_receipt_signature_invalid'
  | 'audit_anchor_network_error'
  | 'audit_anchor_unknown_error';

/** Maps internal errors to bounded, secret-free monitoring event codes. */
export function classifyAuditAnchorFailure(error: unknown): AuditAnchorFailureCode {
  const message = error instanceof Error ? error.message : '';
  if (message === 'audit_chain_verification_failed') return message;
  if (message === 'audit_anchor_ack_too_large') return message;
  if (message === 'audit_anchor_ack_invalid' || message === 'audit_anchor_ack_invalid_json') {
    return 'audit_anchor_ack_invalid';
  }
  if (message === 'audit_anchor_ack_mismatch') return message;
  if (message === 'audit_anchor_receipt_signature_invalid') return message;
  if (message === 'audit_anchor_timeout' || (error instanceof Error && error.name === 'TimeoutError')) {
    return 'audit_anchor_timeout';
  }
  if (/^audit_anchor_http_\d{3}$/.test(message)) return 'audit_anchor_http_error';
  if (message.startsWith('audit_anchor_url_') || message.startsWith('audit_anchor_requires_') ||
      message.startsWith('audit_anchor_token_') || message.startsWith('invalid_audit_chain_') ||
      message === 'approval_database_url_must_be_postgresql' ||
      message.startsWith('GHOST_APPROVAL_DATABASE_URL')) {
    return 'audit_anchor_configuration_error';
  }
  if (error instanceof TypeError) return 'audit_anchor_network_error';
  return 'audit_anchor_unknown_error';
}
