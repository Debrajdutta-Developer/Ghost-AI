/**
 * Shared scientific prompt framing, JSON response normalization, and timeout helpers
 * used across server-side AIProvider implementations.
 */

import {
  AIProviderError,
  type AIResearchRequest,
  type AIResearchResponse,
} from './provider.ts';
import { isConversationalIntent } from './intent-router.ts';

export const EPISTEMIC_LABEL_BY_MODE: Record<
  AIResearchRequest['mode'],
  AIResearchResponse['epistemicLabel']
> = {
  propose_hypothesis: 'HYPOTHESIS_PROPOSAL',
  critique_evidence: 'EVIDENCE_CRITIQUE',
  design_experiment: 'EXPERIMENT_DESIGN',
};

export const SCIENTIFIC_SYSTEM_INSTRUCTION = [
  'You are a rigorous scientific research assistant for GHOST AI.',
  'Follow the supplied intent classification. Do not turn ordinary conversation or direct questions into research tasks.',
  'For GENERAL_CONVERSATION, QUESTION, or CODING intents, answer directly and naturally in the summary; leave proposedStatements and identifiedLimitations empty and falsificationCriteria empty.',
  'Only use structured scientific analysis for explicit RESEARCH, HYPOTHESIS, EXPERIMENT, EVIDENCE_ANALYSIS, VERIFICATION, or CYBERSECURITY_DEFENSE intents.',
  'Never present an unverified hypothesis as an established fact or confirmed discovery.',
  'Always distinguish clearly between established evidence, assumptions, and falsifiable hypotheses.',
  'For scientific research intents, state concrete falsification criteria and explicit limitations or uncertainty bounds.',
  'Refuse any offensive cybersecurity, malware, or unauthorized access requests.',
  'Respond strictly as a single valid JSON object with keys:',
  '"summary" (string), "proposedStatements" (array of strings; empty for conversational intents),',
  '"falsificationCriteria" (string; empty for conversational intents), and "identifiedLimitations" (array of strings; empty for conversational intents).',
  'Do not wrap the JSON in markdown fences or extra prose.',
].join(' ');

export function buildResearchPrompt(request: AIResearchRequest): string {
  return [
    `Domain: ${request.domain}`,
    `Intent: ${request.intent ?? 'RESEARCH'}`,
    `Analysis mode: ${request.mode}`,
    `Research question: ${request.taskQuestion}`,
    `Current context: ${request.contextSummary || 'No prior records yet.'}`,
    isConversationalIntent(request.intent ?? 'RESEARCH')
      ? 'Answer the user directly in a natural conversational style. Do not include hypothesis headings, experiment proposals, falsification criteria, or invented research context.'
      : 'Produce a concise scientific analysis appropriate to the classified intent, with explicit uncertainty, falsification criteria, and limitations where relevant.',
  ].join('\n');
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export interface ParsedStructuredAnalysis {
  summary: string;
  proposedStatements: string[];
  falsificationCriteria: string;
  identifiedLimitations: string[];
}

export function parseStructuredAnalysis(rawText: string): ParsedStructuredAnalysis {
  const cleaned = stripMarkdownJsonFence(rawText);
  if (!cleaned) {
    throw new AIProviderError(
      'UPSTREAM_ERROR',
      502,
      'AI provider returned an empty response.',
    );
  }

  let parsed: Record<string, unknown>;
  try {
    const candidate = JSON.parse(cleaned);
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw new Error('Expected JSON object');
    }
    parsed = candidate as Record<string, unknown>;
  } catch {
    throw new AIProviderError(
      'UPSTREAM_ERROR',
      502,
      'AI provider returned a malformed structured response.',
    );
  }

  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim()
      : 'No summary returned.';
  const proposedStatements = Array.isArray(parsed.proposedStatements)
    ? parsed.proposedStatements
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
    : [];
  const falsificationCriteria =
    typeof parsed.falsificationCriteria === 'string' && parsed.falsificationCriteria.trim()
      ? parsed.falsificationCriteria.trim()
      : 'Must specify empirical falsification criteria prior to testing.';
  const identifiedLimitations = Array.isArray(parsed.identifiedLimitations)
    ? parsed.identifiedLimitations
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
    : ['Generated analysis has not been experimentally verified.'];

  return {
    summary,
    proposedStatements,
    falsificationCriteria,
    identifiedLimitations,
  };
}

export async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  timeoutMessage = 'AI provider request timed out.',
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new AIProviderError('TIMEOUT', 504, timeoutMessage));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
