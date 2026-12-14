import type { ConversationIntent } from './intent-router.ts';
import type { ResearchDomain } from '../../types/domain.ts';

export type TaskPersona =
  | 'conversational'
  | 'professor_tutor'
  | 'designer'
  | 'researcher'
  | 'developer'
  | 'cybersecurity_research';

export type Capability = 'general_ai' | 'defensive_cybersecurity';

export interface TrustedPrincipal {
  subject: string;
  tenantId: string;
  verified: boolean;
  active: boolean;
  capabilities: readonly Capability[];
  authorizationExpiresAt: number;
  revoked: boolean;
  scopes?: readonly string[];
}

export interface OrchestrationDecision {
  persona: TaskPersona;
  capability: Capability;
  allowed: boolean;
  denialCode?: 'CYBERSECURITY_ACCESS_RESTRICTED';
  reason: string;
}

const DESIGN_PATTERN = /\b(design|visual design|ui|ux|wireframe|mockup|layout|branding|logo|prototype)\b|নকশা তৈরি|ইউআই ডিজাইন|ইউএক্স ডিজাইন|লোগো তৈরি/i;
const TUTOR_PATTERN = /\b(teach|explain|lesson|learn|study|tutor|professor|step by step|what is|how does)\b|শেখাও|শেখাও আমাকে|বুঝিয়ে দাও|ব্যাখ্যা কর|পড়াও|ধাপে ধাপে|কীভাবে কাজ করে/i;
const CODING_PATTERN = /\b(code|debug|bug|refactor|typescript|javascript|python|sql|api|implement|compile|function|class)\b|কোড|বাগ|ডিবাগ|প্রোগ্রাম|ফাংশন তৈরি/i;
const CYBER_DOMAIN: ResearchDomain = 'cybersecurity_defense';
const CYBER_RELATED = /\b(cybersecurity|cyber security|penetration test|pentest|vulnerability|exploit|intrusion detection|network security|endpoint security|threat hunting|incident response|malware|ransomware|credential attack|security audit|security assessment)\b|সাইবার নিরাপত্তা|নিরাপত্তা নিরীক্ষা|দুর্বলতা মূল্যায়ন|অনুপ্রবেশ শনাক্ত|ঘটনা প্রতিক্রিয়া|নেটওয়ার্ক নিরাপত্তা/i;

export function resolveTaskPersona(input: string, intent: ConversationIntent): TaskPersona {
  if (intent === 'CYBERSECURITY_DEFENSE' || CYBER_RELATED.test(input)) return 'cybersecurity_research';
  if (intent === 'CODING' || CODING_PATTERN.test(input)) return 'developer';
  if (DESIGN_PATTERN.test(input)) return 'designer';
  if (TUTOR_PATTERN.test(input)) return 'professor_tutor';
  if (
    intent === 'RESEARCH' ||
    intent === 'HYPOTHESIS' ||
    intent === 'EXPERIMENT' ||
    intent === 'EVIDENCE_ANALYSIS' ||
    intent === 'VERIFICATION'
  ) return 'researcher';
  return 'conversational';
}

/**
 * Authorization is independent from persona inference. Only a trusted server-side
 * principal can satisfy this gate. Request-body flags and user-supplied references
 * must never be converted into TrustedPrincipal objects.
 */
export function orchestrateTask(params: {
  input: string;
  intent: ConversationIntent;
  domain?: ResearchDomain;
  trustedPrincipal?: TrustedPrincipal;
  now?: number;
}): OrchestrationDecision {
  const persona = resolveTaskPersona(params.input, params.intent);
  const needsCyber =
    persona === 'cybersecurity_research' ||
    params.domain === CYBER_DOMAIN ||
    CYBER_RELATED.test(params.input);

  if (!needsCyber) {
    return {
      persona,
      capability: 'general_ai',
      allowed: true,
      reason: 'General capability; task persona selected automatically.',
    };
  }

  const principal = params.trustedPrincipal;
  const now = params.now ?? Date.now();
  const authorized = Boolean(
    principal &&
    principal.verified === true &&
    principal.active === true &&
    principal.revoked === false &&
    principal.subject.trim() &&
    principal.tenantId.trim() &&
    principal.capabilities.includes('defensive_cybersecurity') &&
    Number.isFinite(principal.authorizationExpiresAt) &&
    principal.authorizationExpiresAt > now,
  );

  if (!authorized) {
    return {
      persona,
      capability: 'defensive_cybersecurity',
      allowed: false,
      denialCode: 'CYBERSECURITY_ACCESS_RESTRICTED',
      reason: 'A verified, active, non-revoked server-side institutional grant is required.',
    };
  }

  return {
    persona,
    capability: 'defensive_cybersecurity',
    allowed: true,
    reason: 'Verified server-side grant permits the defensive cybersecurity capability.',
  };
}
