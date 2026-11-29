/**
 * Server-only FreeModel adapter using its OpenAI-compatible Chat Completions API.
 * Never import this module from browser/client code.
 */
import type { ServerConfig } from '../config/server-config.ts';
import { assertDefensiveResearchIntent } from '../security/policy.ts';
import type {
  AIProvider,
  AIProviderStatus,
  AIResearchRequest,
  AIResearchResponse,
} from './provider.ts';

const BASE_URL = 'https://freemodel.in/v1';
const EPISTEMIC_LABEL_BY_MODE: Record<
  AIResearchRequest['mode'],
  AIResearchResponse['epistemicLabel']
> = {
  propose_hypothesis: 'HYPOTHESIS_PROPOSAL',
  critique_evidence: 'EVIDENCE_CRITIQUE',
  design_experiment: 'EXPERIMENT_DESIGN',
};

const SYSTEM_INSTRUCTION = [
  'You are a rigorous scientific research assistant for GHOST AI.',
  'Never present an unverified hypothesis as an established fact or confirmed discovery.',
  'Clearly distinguish established evidence, assumptions, and falsifiable hypotheses.',
  'State concrete falsification criteria and explicit limitations or uncertainty.',
  'Refuse offensive cybersecurity, malware, and unauthorized access requests.',
  'Return only a valid JSON object with keys: summary, proposedStatements, falsificationCriteria, identifiedLimitations.',
  'summary and falsificationCriteria must be strings; proposedStatements and identifiedLimitations must be arrays of strings.',
].join(' ');

type Fetcher = typeof fetch;

function extractContent(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const first = choices[0] as { message?: { content?: unknown } };
  return typeof first?.message?.content === 'string' ? first.message.content.trim() : '';
}

function parseAnalysis(raw: string): {
  summary: string;
  proposedStatements: string[];
  falsificationCriteria: string;
  identifiedLimitations: string[];
} {
  const normalized = raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  let parsed: unknown;
  try {
    parsed = JSON.parse(normalized);
  } catch {
    throw new Error('FreeModel returned malformed structured JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('FreeModel returned an invalid analysis object.');
  }
  const value = parsed as Record<string, unknown>;
  if (typeof value.summary !== 'string' || !value.summary.trim()) {
    throw new Error('FreeModel response is missing a valid summary.');
  }
  if (typeof value.falsificationCriteria !== 'string' || !value.falsificationCriteria.trim()) {
    throw new Error('FreeModel response is missing falsification criteria.');
  }
  if (!Array.isArray(value.proposedStatements) || !Array.isArray(value.identifiedLimitations)) {
    throw new Error('FreeModel response is missing required analysis arrays.');
  }
  return {
    summary: value.summary.trim(),
    proposedStatements: value.proposedStatements.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    ),
    falsificationCriteria: value.falsificationCriteria.trim(),
    identifiedLimitations: value.identifiedLimitations.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    ),
  };
}

export class FreeModelProvider implements AIProvider {
  public readonly providerName = 'freemodel';
  private readonly config: ServerConfig;
  private readonly fetcher: Fetcher;

  constructor(config: ServerConfig, fetcher: Fetcher = fetch) {
    this.config = config;
    this.fetcher = fetcher;
  }

  public async getStatus(): Promise<AIProviderStatus> {
    return {
      provider: this.providerName,
      model: this.config.aiModel,
      configured: Boolean(this.config.freeModelApiKey),
      sandboxMode: this.config.sandboxMode,
    };
  }

  public async analyzeResearch(request: AIResearchRequest): Promise<AIResearchResponse> {
    assertDefensiveResearchIntent({
      domain: request.domain,
      text: `${request.taskQuestion}\n${request.contextSummary}`,
      cybersecurityAuthorizationRef:
        request.domain === 'cybersecurity_defense' ? 'SERVER-VERIFIED-SCOPE' : undefined,
    });

    if (!this.config.freeModelApiKey) {
      throw new Error('FreeModel API key is not configured on the server.');
    }

    let response: Response;
    try {
      response = await this.fetcher(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.freeModelApiKey}`,
        },
        body: JSON.stringify({
          model: this.config.aiModel,
          messages: [
            { role: 'system', content: SYSTEM_INSTRUCTION },
            {
              role: 'user',
              content: [
                `Domain: ${request.domain}`,
                `Analysis mode: ${request.mode}`,
                `Research question: ${request.taskQuestion}`,
                `Current context: ${request.contextSummary}`,
                'Provide 2-3 testable statements, concrete falsification criteria, and 2-3 limitations.',
              ].join('\n'),
            },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        throw new Error('FreeModel request timed out after 45 seconds.');
      }
      throw new Error('Unable to reach FreeModel. Check server network connectivity.');
    }

    if (response.status === 401) throw new Error('FreeModel rejected the API key (HTTP 401).');
    if (response.status === 403) throw new Error('FreeModel denied access to this model (HTTP 403).');
    if (response.status === 429) throw new Error('FreeModel rate limit reached (HTTP 429).');
    if (response.status >= 500) throw new Error(`FreeModel service error (HTTP ${response.status}).`);
    if (!response.ok) throw new Error(`FreeModel request failed (HTTP ${response.status}).`);

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('FreeModel returned an unreadable response.');
    }

    const rawText = extractContent(payload);
    if (!rawText) throw new Error('FreeModel returned an empty response.');
    const analysis = parseAnalysis(rawText);

    return {
      provider: this.providerName,
      model: this.config.aiModel,
      epistemicLabel: EPISTEMIC_LABEL_BY_MODE[request.mode],
      ...analysis,
      generatedAt: new Date().toISOString(),
    };
  }
}
