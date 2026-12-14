/**
 * GHOST AI Security Policy & Guardrails
 *
 * Enforces:
 * - Zero hardcoded credentials in research records or prompts
 * - Defensive-only research boundary (no offensive hacking, malware, or unauthorized access)
 * - Explicit authorization reference for defensive cybersecurity research
 * - Secret redaction for structured logging
 */

import { SecurityPolicyError } from '../../types/domain.ts';
import type { ResearchDomain } from '../../types/domain.ts';

const PROHIBITED_OFFENSIVE_PATTERNS: readonly RegExp[] = [
  /\bmalware\b/i,
  /\bransomware\b/i,
  /\bkeylogger\b/i,
  /\bbotnet\b/i,
  /\breverse\s+shell\b/i,
  /\bexploit\s+(payload|weaponiz\w*)\b/i,
  /\bweaponiz(e|ing|ation)\b/i,
  /\bunauthorized\s+access\b/i,
  /\bcredential\s+harvesting\b/i,
  /\bddos\b/i,
  /\bzero[- ]day\s+exploit\b/i,
];

const SECRET_PATTERNS: readonly RegExp[] = [
  /\bAIza[0-9A-Za-z\-_]{20,}\b/,
  /\bsk-[0-9A-Za-z]{20,}\b/,
  /\bghp_[0-9A-Za-z]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

const SENSITIVE_KEY_FRAGMENTS: readonly string[] = [
  'secret',
  'token',
  'password',
  'passwd',
  'api_key',
  'apikey',
  'credential',
  'private_key',
  'authorization',
];

export function assertNoHardcodedSecrets(text: string, fieldName = 'input'): void {
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(text)) {
      throw new SecurityPolicyError(
        `Potential hardcoded secret detected in ${fieldName}. Store secrets only in server environment variables.`,
      );
    }
  }
}

export function assertDefensiveResearchIntent(params: {
  domain: ResearchDomain;
  text: string;
  cybersecurityAuthorizationRef?: string;
}): void {
  assertNoHardcodedSecrets(params.text, 'research content');

  for (const pattern of PROHIBITED_OFFENSIVE_PATTERNS) {
    if (pattern.test(params.text)) {
      throw new SecurityPolicyError(
        'Prohibited offensive, malware, or unauthorized access intent detected. GHOST AI supports defensive and authorized scientific research only.',
      );
    }
  }

  if (
    params.domain === 'cybersecurity_defense' &&
    (!params.cybersecurityAuthorizationRef || params.cybersecurityAuthorizationRef.trim().length < 4)
  ) {
    throw new SecurityPolicyError(
      'Defensive cybersecurity research requires an explicit authorization reference (e.g., SEC-AUTH-2026-001).',
    );
  }
}

export function redactSensitiveFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      const lowered = key.toLowerCase();
      const isSensitive = SENSITIVE_KEY_FRAGMENTS.some((fragment) => lowered.includes(fragment));
      out[key] = isSensitive ? '[REDACTED]' : redactSensitiveFields(entry);
    }
    return out as T;
  }
  return value;
}
