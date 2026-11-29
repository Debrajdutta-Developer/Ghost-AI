/**
 * Server-only GeminiProvider implementing the provider-agnostic AIProvider boundary.
 *
 * Uses @google/genai strictly on the server with GEMINI_API_KEY from process.env.
 * Never import this module in browser/client code.
 */

import { GoogleGenAI, Type } from '@google/genai';
import type { ServerConfig } from '../config/server-config.ts';
import { assertDefensiveResearchIntent } from '../security/policy.ts';
import type {
  AIProvider,
  AIProviderStatus,
  AIResearchRequest,
  AIResearchResponse,
} from './provider.ts';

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
  'Always distinguish clearly between established evidence, assumptions, and falsifiable hypotheses.',
  'Always state concrete falsification criteria and explicit limitations or uncertainty bounds.',
  'Refuse any offensive cybersecurity, malware, or unauthorized access requests.',
  'Respond strictly as concise, structured JSON matching the requested schema.',
].join(' ');

export class GeminiProvider implements AIProvider {
  public readonly providerName = 'gemini';
  private readonly config: ServerConfig;

  constructor(config: ServerConfig) {
    this.config = config;
  }

  public async getStatus(): Promise<AIProviderStatus> {
    return {
      provider: this.providerName,
      model: this.config.aiModel,
      configured: Boolean(this.config.geminiApiKey),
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

    if (!this.config.geminiApiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Configure it in Settings > Secrets or server environment variables.',
      );
    }

    const ai = new GoogleGenAI({
      apiKey: this.config.geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const prompt = [
      `Domain: ${request.domain}`,
      `Analysis mode: ${request.mode}`,
      `Research question: ${request.taskQuestion}`,
      `Current context: ${request.contextSummary}`,
      'Produce a concise scientific analysis with 2-3 proposed statements, explicit falsification criteria, and 2-3 limitations.',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: this.config.aiModel,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Concise neutral scientific summary distinguishing hypotheses from facts.',
            },
            proposedStatements: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 3 testable hypotheses, evidence critiques, or experiment steps.',
            },
            falsificationCriteria: {
              type: Type.STRING,
              description: 'Concrete condition that would falsify or reject the claim.',
            },
            identifiedLimitations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Explicit limitations, boundary conditions, and uncertainty sources.',
            },
          },
          required: [
            'summary',
            'proposedStatements',
            'falsificationCriteria',
            'identifiedLimitations',
          ],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('AI provider returned an empty response.');
    }

    let parsed: {
      summary?: unknown;
      proposedStatements?: unknown;
      falsificationCriteria?: unknown;
      identifiedLimitations?: unknown;
    };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('AI provider returned malformed structured JSON.');
    }

    const summary = typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim()
      : 'No summary returned.';
    const proposedStatements = Array.isArray(parsed.proposedStatements)
      ? parsed.proposedStatements.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [];
    const falsificationCriteria =
      typeof parsed.falsificationCriteria === 'string' && parsed.falsificationCriteria.trim()
        ? parsed.falsificationCriteria.trim()
        : 'Must specify empirical falsification criteria prior to testing.';
    const identifiedLimitations = Array.isArray(parsed.identifiedLimitations)
      ? parsed.identifiedLimitations.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : ['Generated analysis has not been experimentally verified.'];

    return {
      provider: this.providerName,
      model: this.config.aiModel,
      epistemicLabel: EPISTEMIC_LABEL_BY_MODE[request.mode],
      summary,
      proposedStatements,
      falsificationCriteria,
      identifiedLimitations,
      generatedAt: new Date().toISOString(),
    };
  }
}
