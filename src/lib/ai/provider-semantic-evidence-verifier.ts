import type { AIProvider } from './provider.ts';
import type { SemanticEvidenceVerifier } from './semantic-evidence-verification.ts';

/**
 * Bridges the server-selected provider into the semantic verifier contract.
 * It does not change user permissions and is only constructed when explicitly enabled.
 */
export class ProviderSemanticEvidenceVerifier implements SemanticEvidenceVerifier {
  constructor(private readonly provider: AIProvider) {}

  public async assess(
    input: Parameters<SemanticEvidenceVerifier['assess']>[0],
    options?: Parameters<SemanticEvidenceVerifier['assess']>[1],
  ): Promise<Awaited<ReturnType<SemanticEvidenceVerifier['assess']>>> {
    if (!this.provider.assessEvidence) {
      throw new Error('Selected AI provider does not implement semantic evidence assessment.');
    }
    return this.provider.assessEvidence(input, options);
  }
}
