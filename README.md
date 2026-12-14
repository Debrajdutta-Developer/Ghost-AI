# GHOST AI

> *"Explore the boundaries of human knowledge through rigorous research, evidence-based reasoning, experimentation and verification."*

GHOST AI is a modular research intelligence platform built with React, TypeScript, Vite, and Express. It enforces strict epistemic separation between established facts, falsifiable hypotheses, controlled experiments, independent verification, and accepted discoveries.

## Key Capabilities (Current Baseline)

- **Epistemic Domain Model (`src/types/domain.ts`, `src/features/*`)**: Enforces clear boundaries between `Fact`, `Hypothesis`, `Evidence`, `Experiment`, `Verification`, and `DiscoveryClaim`, including lifecycle state machines and mandatory tracking of failed experiments and contradicting evidence.
- **Provider-Agnostic AI Boundary (`src/lib/ai/`)**: Supports server-side selection via `GHOST_AI_PROVIDER` between `GeminiProvider` (`@google/genai`) and `FreeModelProvider` (official `openai` SDK targeting `https://freemodel.in/v1` with model-list verification). Browser code calls `/api/ai/analyze` via `HttpAIProvider` and never receives secret credentials.
- **FreeModel two-tier routing**: `FREEMODEL_DEFAULT_API_KEY` + `GHOST_AI_MODEL` handle routine requests; `FREEMODEL_ADVANCED_API_KEY` + `GHOST_AI_COMPLEX_MODEL` handle requests flagged as complex by the deterministic intent router. If the advanced tier returns HTTP 429 and the two keys are distinct, the request is retried once using the default tier. Exact model IDs are verified against the provider's live model list. Advanced requests also receive an independent second opinion from `claude-haiku-5-5` when that model is available to the configured key. The review is returned as a separate, explicitly unverified `teacherReview`; exact-text differences are review signals, not factual verification or consensus. Reviewer failure does not discard the primary response.
- **Central Configuration (`src/lib/config/`)**: Separates server-only environment variables (`GHOST_AI_PROVIDER`, `GHOST_AI_MODEL`, `GEMINI_API_KEY`, `FREEMODEL_API_KEY`, `GHOST_AI_TIMEOUT_MS`, `GHOST_SANDBOX_MODE`) from safe browser configuration (`VITE_*`).
- **Defensive Security Guardrails (`src/lib/security/policy.ts`)**: Rejects hardcoded secrets, prohibits offensive cybersecurity/malware intents, requires explicit authorization references for defensive cybersecurity research, enforces timeouts and sanitized error responses, and redacts sensitive fields in logs.
- **Source Retrieval Workflow (`src/lib/ai/source-retrieval-workflow.ts`)**: Provides opt-in live HTTPS retrieval for explicitly allowlisted public hosts, pinned-IP requests, bounded content capture, provenance snapshots, SHA-256 re-verification, and citation validation in the `/api/ai/analyze` workflow. Disabled by default; snapshots are not persisted. See [workflow boundaries](docs/architecture/SOURCE_RETRIEVAL_WORKFLOW.md).\n- **Preserved Python Foundation (`ghost-ai/`)**: Retains the Milestone 1 Python 3.12+ Pydantic models and pytest test suite as a standalone subproject for future scientific compute integration.

## GHOST OS (Linux-based platform track)

GHOST OS is being developed as a Linux-based computing ecosystem, not a Linux replacement. The initial strategy preserves upstream Linux kernel, drivers, systemd, desktop protocols and existing application ecosystems while adding optional GHOST-native platform services.

- [OS overview](os/README.md)
- [System architecture](os/ARCHITECTURE.md)
- [Compatibility contract](os/COMPATIBILITY.md)
- [Engineering roadmap](os/ROADMAP.md)

Current status: architecture baseline only; no bootable image or installer exists yet. The first implementation milestone is a safe, read-only user-space prototype.

## Frontier Research Roadmap

- [GHOST AI Frontier Research Intelligence roadmap](docs/architecture/GHOST_AI_FRONTIER_RESEARCH_ROADMAP.md) — product vision, research lifecycle, teacher–student learning, federated learning, evaluation and security boundaries.

## Quick Start

1. **Configure environment variables** (copy `.env.example` to `.env` for local development; never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   - For **Gemini**: set `GHOST_AI_PROVIDER=gemini`, `GHOST_AI_MODEL=gemini-4-hydrogen`, and `GEMINI_API_KEY` in server environment / **Settings > Secrets**.
   - For **FreeModel**: set `GHOST_AI_PROVIDER=freemodel`, `GHOST_AI_MODEL` to a verified default model ID, `GHOST_AI_COMPLEX_MODEL` to the advanced model ID, and configure `FREEMODEL_DEFAULT_API_KEY` plus `FREEMODEL_ADVANCED_API_KEY` in server environment / encrypted secrets. `GHOST_AI_REVIEW_MODEL` defaults to `claude-haiku-5-5` for advanced second opinions; the model must be available to the configured advanced key.

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Run development server** (Express API + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```

4. **Run quality gates**:
   ```bash
   npm run lint    # TypeScript type-check (tsc --noEmit)
   npm test        # Automated domain, provider, and security unit tests (zero live API calls)
   npm run build   # Production Vite bundle
   ```

## Production Deployment (Render)

`render.yaml` configures GHOST AI as a persistent Node.js Web Service (`npm install && npm run build`, `npm start`, health check at `/api/health`). Set `FREEMODEL_API_KEY` in Render's encrypted Environment Variables panel—never commit secrets to GitHub.

## Product feature register

- [Feature catalog](features/FEATURE_CATALOG.md) — complete product scope and capabilities.
- [Implementation status](features/IMPLEMENTATION_STATUS.md) — verified, partial, blocked and planned work.
- [Delivery backlog](features/DELIVERY_BACKLOG.md) — prioritized tasks and acceptance criteria.
- [Architecture principles](features/ARCHITECTURE_PRINCIPLES.md) — product, security and privacy rules.

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — System architecture, module responsibilities, AI provider boundary, security principles, and extension points.
- [`docs/research-model.md`](docs/research-model.md) — Core domain model specifications, scientific integrity invariants, and research lifecycle state machines.



### Automatic research discovery

Research-oriented requests can automatically search OpenAlex, Crossref and Wikipedia without a paid search API key. These public providers cover scholarly records, DOI metadata and general-reference discovery; they are not a universal web crawler. Brave Search is optional, never mandatory. Search results are discovery leads only. At most three results are retrieved automatically, and only when each exact hostname is already in `GHOST_SOURCE_ALLOWED_HOSTS` and a retrieval adapter is configured. Full-page snapshots then pass through SHA-256, citation, evidence-graph and optional semantic-verification workflows. Search snippets are never injected as evidence.

Flowda is an optional Markdown extraction adapter configured with the server-only `FLOWDA_API_KEY`. Without it, GHOST AI uses the existing allowlisted HTTPS extractor. Neither search nor extraction bypasses the exact source-host allowlist or the operator's rights/provenance policy. See [the retrieval and search workflow](docs/architecture/SOURCE_RETRIEVAL_WORKFLOW.md).
