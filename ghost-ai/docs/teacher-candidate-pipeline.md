# Teacher Candidate Pipeline

External AI providers are optional teachers during the transition toward an
independently trained GHOST AI model. Teacher outputs are untrusted candidates,
never ground truth.

1. Capture provider/model metadata and task, prompt, answer, citations,
   provenance, consent, and rights status.
2. Validate the candidate schema.
3. Detect normalized duplicates.
4. Detect materially different answers for the same task and route them to
   human review.
5. Keep candidates pending until a human explicitly approves them.
6. Export only approved, consented, rights-cleared, provenance-verified
   candidates into training JSONL.
7. Build a deterministic dataset manifest.
8. Train a student candidate in isolation.
9. Run frozen benchmark and safety checks.
10. Keep the result candidate-only until a human release gate approves it.

The pipeline does not call external providers, scrape private data, extract
hidden reasoning, or execute arbitrary provider-supplied code.
