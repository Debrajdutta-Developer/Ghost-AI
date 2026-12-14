import 'dotenv/config';
import { loadServerConfig } from '../src/lib/config/server-config.ts';
import { createAIProvider } from '../src/lib/ai/factory.ts';
import { ProviderSemanticEvidenceVerifier } from '../src/lib/ai/provider-semantic-evidence-verifier.ts';
import { runSemanticEvidenceBenchmark } from '../src/lib/ai/semantic-evidence-benchmark.ts';

async function main(): Promise<void> {
  const config = loadServerConfig();
  if (!config.semanticEvidenceEnabled) {
    throw new Error('Set GHOST_SEMANTIC_EVIDENCE_ENABLED=true before running the paid/live semantic benchmark.');
  }
  const provider = createAIProvider(config);
  if (!provider.assessEvidence) {
    throw new Error('The selected provider does not implement semantic evidence assessment.');
  }
  const report = await runSemanticEvidenceBenchmark(new ProviderSemanticEvidenceVerifier(provider));
  process.stdout.write(JSON.stringify(report, null, 2) + '\\n');
}

main().catch((error: unknown) => {
  process.stderr.write((error instanceof Error ? error.message : 'Benchmark failed.') + '\\n');
  process.exitCode = 1;
});
