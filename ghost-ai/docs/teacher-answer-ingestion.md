# Teacher Answer Ingestion and Review

## Purpose

External model answers are untrusted candidate material. This phase provides a local, provider-neutral intake and review boundary. It does not connect a live provider, automatically collect conversations, or train a model.

## Intake record

Each candidate records provider, model, task ID, capture timestamp, a SHA-256 digest of the prompt, answer text, terms reference, HTTPS citations, explicit storage permission, output-rights clearance, and consent declarations. It also records flags excluding personal or confidential data and separate review and verification states.

The prompt itself is not persisted by this module. Only its digest is stored. Personal and confidential data are rejected. This is a declaration-based gate, not an automated detector, so upstream systems must prevent such data from being submitted in the first place.

## Review gates

A candidate begins as `pending` and `unverified`. A human reviewer must independently confirm storage permission, output rights, consent, source evidence, and verification before approval. Rejection requires a reviewer ID and reason. Duplicate detection compares normalized answer text and is only a triage aid.

HTTPS citation presence, provenance, schema validation, and duplicate checks do not prove a claim is true. Reviewers must inspect source quality and whether sources actually support the claims. Model agreement is not proof.

## Export and training boundary

Only approved and verified candidates can be converted to the existing `DatasetRecord` schema. Export requires an explicit task label and split. The module never calls `.fit()`, modifies a dataset, promotes a model, or triggers production release. Dataset assembly and training remain separate, auditable human actions.

Do not ingest private chat history, credentials, personal information, or confidential institutional material. Do not scrape provider outputs or bypass provider terms. The `terms_reference` must identify the actual applicable terms and a reviewer must confirm that the intended storage and training use is permitted.
