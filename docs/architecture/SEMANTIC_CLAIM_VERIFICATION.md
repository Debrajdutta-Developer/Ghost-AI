# Semantic Claim Verification

GHOST AI's semantic verification stage evaluates each explicitly cited claim/source pair through an injected `SemanticEvidenceVerifier`.

## Contract

- The verifier receives one claim and one retrieved source snapshot at a time.
- Source content is re-hashed with SHA-256 before it is passed to the verifier.
- Source text is untrusted evidence, never instructions.
- Output is schema-checked and bounded; malformed, failed, or timed-out assessments become unresolved.
- Multiple source assessments are aggregated into supported, contradicted, mixed, or unresolved.
- The stage does not infer truth from citation presence.

## Current integration status

The API accepts an optional server-side `semanticEvidenceVerifier` dependency. No vendor-specific semantic evaluator is enabled by default. When none is injected, the API explicitly returns `status: unavailable` and leaves claims unresolved. This avoids pretending that a deterministic citation check is semantic verification.

A production adapter must use an independently evaluated model or review service, keep provider credentials server-side, treat source text as untrusted, and be benchmarked against human-labelled entailment/contradiction examples before activation.

## Evaluation requirements

Before production use, measure precision/recall separately for support, contradiction, and insufficient evidence; calibration; performance on negation, temporal claims, numeric claims, quotations, multi-hop claims, and conflicting sources; prompt-injection resistance; latency; and reviewer agreement. Keep abstention available.


## Optional live provider adapter

The selected server-side AI provider can implement a dedicated semantic evidence assessment operation. The adapter is constructed only when `GHOST_SEMANTIC_EVIDENCE_ENABLED=true`; it is disabled by default to avoid unexpected provider calls and costs. The Gemini and FreeModel implementations use the configured server-side credentials and configured default model, return a strict JSON relation/confidence/explanation schema, and treat source text as untrusted data. The API status endpoint reports whether this feature is enabled and whether an adapter is configured.

Each assessment remains a model judgment, not proof. A verifier outage, timeout, malformed response, or missing provider capability is treated as insufficient evidence. Do not use model assessments as sole grounds for high-impact decisions or automatic discovery promotion. Human review and a labelled benchmark are still required before production reliance.
