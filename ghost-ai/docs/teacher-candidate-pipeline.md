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


## CLI workflow

From the `ghost-ai/` directory:

```bash
python -m ghost_ai.learning.cli teacher-review \
  --input data/teacher-candidates.jsonl \
  --output artifacts/teacher-review-queue.json
```

The review command creates a queue; it does not approve candidates. A human
reviewer must explicitly set `human_status` to `approved` or `rejected` in
the candidate JSONL after reviewing the source and rights. The loader rejects
malformed metadata, non-boolean consent/rights/provenance fields, and duplicate
candidate IDs.

Export the reviewed candidates:

```bash
python -m ghost_ai.learning.cli teacher-export \
  --input data/teacher-candidates-reviewed.jsonl \
  --output data/teacher-approved-training.jsonl \
  --label research \
  --split train
```

Only approved candidates with all three permission/provenance booleans set to
true are exported. The label and split are explicit human inputs. The output
can then be passed to the existing `pipeline` command after combining it with
a sufficiently populated, reviewed dataset. Never mark a candidate approved
without checking the source terms and the actual permission basis.
