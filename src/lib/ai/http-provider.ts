/**
 * Browser-side AIProvider implementation communicating exclusively with
 * GHOST AI's server-side /api/ai/* boundary.
 *
 * Contains zero vendor SDK imports and zero API key handling.
 */

import type {
  AIProvider,
  AIProviderStatus,
  AIRequestOptions,
  AIResearchRequest,
  AIResearchResponse,
} from './provider.ts';

export class HttpAIProvider implements AIProvider {
  public readonly providerName = 'server-proxy';
  private readonly apiBaseUrl: string;

  constructor(apiBaseUrl = '/api') {
    this.apiBaseUrl = apiBaseUrl.replace(/\/+$/, '');
  }

  public async getStatus(): Promise<AIProviderStatus> {
    const res = await fetch(`${this.apiBaseUrl}/ai/status`);
    if (!res.ok) {
      throw new Error(`Unable to read AI provider status (HTTP ${res.status}).`);
    }
    return (await res.json()) as AIProviderStatus;
  }

  public async analyzeResearch(
    request: AIResearchRequest,
    options?: AIRequestOptions,
  ): Promise<AIResearchResponse> {
    const res = await fetch(`${this.apiBaseUrl}/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: options?.signal,
    });

    const payload = (await res.json().catch(() => ({}))) as { error?: string } & Partial<AIResearchResponse>;
    if (!res.ok) {
      throw new Error(payload.error || `AI analysis request failed (HTTP ${res.status}).`);
    }
    return payload as AIResearchResponse;
  }
}
