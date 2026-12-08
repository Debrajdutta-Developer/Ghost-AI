# GHOST AI — Independent Model and Live Intelligence Roadmap

**Status date:** 2026-12-08  
**Implementation branch:** `feature/live-intelligence-weather-news`

## Current baseline — do not overstate

- `ghost-ai/src/ghost_ai/learning/tiny_gpt.py` contains a real decoder-only Transformer trained with next-token prediction and a byte-level BPE tokenizer with UTF-8 byte fallback.
- The current experiment uses a very small synthetic Bengali-English corpus, a short context window, and a bounded CPU CI training run. It is a research candidate, not a production conversational model.
- The Naive Bayes and neural student classifiers are separate task-classification experiments; neither is a generative assistant.
- The deployed chat currently calls the configured external inference provider. The tiny GPT checkpoint is not the production chat model.
- Live weather/news endpoints are being added separately from model weights. External facts must never be described as learned model knowledge.

## Workstream A — GHOST Model v0.2

### A1. Data foundation
1. Replace the tiny demonstration corpus with a versioned Bengali-English corpus assembled only from original, public-domain, permissively licensed, or explicitly authorized material.
2. Store per-document source, license, language, collection date, checksum, and permitted use.
3. Deduplicate exact and near-duplicate documents before splitting.
4. Split by document/source before tokenization to prevent train/validation/test leakage.
5. Keep a held-out evaluation set untouched by training and prompt tuning.

### A2. Architecture and training
1. Preserve the current tiny checkpoint as the v0.1 baseline.
2. Add configurable context length, vocabulary size, model width, layer count, attention heads, dropout, seed, batch size, gradient accumulation, and learning rate.
3. Add warm-up plus cosine learning-rate decay, gradient clipping, periodic validation, early stopping, and resumable checkpoints.
4. Compare tokenizer compression and language quality on the same held-out corpus.
5. Scale parameter count only when data volume and compute support it; do not use GitHub Actions CPU as the main large-model training environment.
6. Save model config, tokenizer, dataset-manifest hash, training config, metrics, code revision, and checkpoint SHA-256 together.

### A3. Evaluation and release gates
- Track train/validation/test loss and bits-per-byte, not training loss alone.
- Add Bengali and English next-token benchmarks, repetition tests, UTF-8 round-trip tests, prompt-continuation tests, and regression fixtures.
- Require held-out improvement over v0.1 and no material regression on either language before promotion.
- Keep every trained artifact `candidate_only` until a separate human-reviewed release gate passes.
- Never train on private chat histories, confidential institutional data, or unlicensed scraped material.

### A4. Deployment boundary
- Build a standalone inference adapter for the GHOST checkpoint.
- The app must report which model actually generated an answer.
- External provider fallback, if enabled, must be clearly identified; it must not be presented as GHOST-owned model inference.
- Do not route production users to the tiny checkpoint until latency, memory, output quality, and safety tests pass.

## Workstream B — Live Intelligence Layer

### B1. Initial keyless data sources
- Weather: Open-Meteo geocoding and forecast APIs. The non-commercial service is available without an API key; attribution is required.
- News: GDELT DOC 2.0 article search. Queries are limited to a recent time window and must be cached and rate-limited.

### B2. API contract added on this branch
- `GET /api/live/weather?city=Kolkata`
- `GET /api/live/news?q=India`

Responses include provider identity, retrieval time, source metadata, and limitations. The endpoints normalize and validate upstream responses, restrict article links to HTTPS, cache results, rate-limit requests, and avoid exposing upstream error details.

### B3. Required next integration
1. Detect time-sensitive intents such as current weather, today's news, latest developments, and current conditions.
2. Call only the relevant live-data provider on the server.
3. Pass retrieved facts into the model as explicitly marked, untrusted, timestamped context.
4. Require the model to distinguish live source facts from its own generated explanation.
5. Return source links and retrieval timestamps in the chat response.
6. If the provider fails or returns no results, say live data is unavailable; never invent current facts.
7. Add tests for freshness, stale-cache behavior, provider failure, prompt-injection in source text, and source attribution.

## Non-goals
- Live data is not used as training data automatically.
- Weather/news retrieval does not make model weights more capable.
- A tiny scratch-trained model is not expected to match large general-purpose models.
- No paid API or credit card is required for the initial Open-Meteo/GDELT prototype, but upstream fair-use limits and attribution still apply.
