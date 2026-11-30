# GHOST AI

> *"Explore the boundaries of human knowledge through rigorous research, evidence-based reasoning, experimentation and verification."*

GHOST AI is a modular research intelligence platform built with React, TypeScript, Vite, and Express. It enforces strict epistemic separation between established facts, falsifiable hypotheses, controlled experiments, independent verification, and accepted discoveries.

## Key Capabilities (Current Baseline)

- **Epistemic Domain Model (`src/types/domain.ts`, `src/features/*`)**: Enforces clear boundaries between `Fact`, `Hypothesis`, `Evidence`, `Experiment`, `Verification`, and `DiscoveryClaim`, including lifecycle state machines and mandatory tracking of failed experiments and contradicting evidence.
- **Provider-Agnostic AI Boundary (`src/lib/ai/`)**: Supports server-side selection via `GHOST_AI_PROVIDER` between `GeminiProvider` (`@google/genai`) and `FreeModelProvider` (official `openai` SDK targeting `https://freemodel.in/v1` with model-list verification). Browser code calls `/api/ai/analyze` via `HttpAIProvider` and never receives secret credentials.
- **FreeModel two-tier routing**: `FREEMODEL_DEFAULT_API_KEY` + `GHOST_AI_MODEL` handle routine requests; `FREEMODEL_ADVANCED_API_KEY` + `GHOST_AI_COMPLEX_MODEL` handle requests flagged as complex by the deterministic intent router. If the advanced tier returns HTTP 429 and the two keys are distinct, the request is retried once using the default tier. Exact model IDs are verified against the provider's live model list. Claude Haiku is not selected until its exact catalog ID is confirmed.
- **Central Configuration (`src/lib/config/`)**: Separates server-only environment variables (`GHOST_AI_PROVIDER`, `GHOST_AI_MODEL`, `GEMINI_API_KEY`, `FREEMODEL_API_KEY`, `GHOST_AI_TIMEOUT_MS`, `GHOST_SANDBOX_MODE`) from safe browser configuration (`VITE_*`).
- **Defensive Security Guardrails (`src/lib/security/policy.ts`)**: Rejects hardcoded secrets, prohibits offensive cybersecurity/malware intents, requires explicit authorization references for defensive cybersecurity research, enforces timeouts and sanitized error responses, and redacts sensitive fields in logs.
- **Preserved Python Foundation (`ghost-ai/`)**: Retains the Milestone 1 Python 3.12+ Pydantic models and pytest test suite as a standalone subproject for future scientific compute integration.

## Quick Start

1. **Configure environment variables** (copy `.env.example` to `.env` for local development; never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   - For **Gemini**: set `GHOST_AI_PROVIDER=gemini`, `GHOST_AI_MODEL=gemini-4-hydrogen`, and `GEMINI_API_KEY` in server environment / **Settings > Secrets**.
   - For **FreeModel**: set `GHOST_AI_PROVIDER=freemodel`, `GHOST_AI_MODEL=<verified model ID from https://freemodel.in/v1/models>`, and `FREEMODEL_API_KEY` in server environment / encrypted secrets.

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

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — System architecture, module responsibilities, AI provider boundary, security principles, and extension points.
- [`docs/research-model.md`](docs/research-model.md) — Core domain model specifications, scientific integrity invariants, and research lifecycle state machines.
