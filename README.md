# GHOST AI

> *"Explore the boundaries of human knowledge through rigorous research, evidence-based reasoning, experimentation and verification."*

GHOST AI is a modular research intelligence platform built with React, TypeScript, Vite, and Express. It enforces strict epistemic separation between established facts, falsifiable hypotheses, controlled experiments, independent verification, and accepted discoveries.

## Key Capabilities (Current Baseline)

- **Epistemic Domain Model (`src/types/domain.ts`, `src/features/*`)**: Enforces clear boundaries between `Fact`, `Hypothesis`, `Evidence`, `Experiment`, `Verification`, and `DiscoveryClaim`, including lifecycle state machines and mandatory tracking of failed experiments and contradicting evidence.
- **Provider-Agnostic AI Boundary (`src/lib/ai/`)**: Keeps vendor integrations server-side behind the `AIProvider` interface. Gemini uses `@google/genai`; FreeModel uses its OpenAI-compatible Chat Completions endpoint. Browser code calls `/api/ai/analyze` via `HttpAIProvider` and never receives provider credentials.
- **Central Configuration (`src/lib/config/`)**: Selects `gemini` or `freemodel` through `GHOST_AI_PROVIDER`. Server-only credentials are `GEMINI_API_KEY` and `FREEMODEL_API_KEY`; browser-safe configuration uses `VITE_*` only.
- **Defensive Security Guardrails (`src/lib/security/policy.ts`)**: Rejects hardcoded secrets, prohibits offensive cybersecurity/malware intents, requires explicit authorization references for defensive cybersecurity research, and redacts sensitive fields in logs.
- **Preserved Python Foundation (`ghost-ai/`)**: Retains the Milestone 1 Python 3.12+ Pydantic models and pytest test suite as a standalone subproject for future scientific compute integration.

## Quick Start

1. **Configure environment variables** (copy `.env.example` to `.env`; never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   Set `FREEMODEL_API_KEY` for FreeModel or `GEMINI_API_KEY` for Gemini in the server environment or secret settings. Select the provider with `GHOST_AI_PROVIDER` (`freemodel` or `gemini`). Set `GHOST_AI_MODEL` to an exact model ID available from the selected provider's model list.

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
   npm test        # Automated domain, security, provider, and configuration tests
   npm run build   # Production Vite bundle
   ```

## FreeModel API

- OpenAI-compatible base URL: `https://freemodel.in/v1`
- Chat endpoint: `/chat/completions`
- Model discovery: `GET /models`
- Server-side key: `FREEMODEL_API_KEY` (never expose through a `VITE_*` variable)

The `.env.example` contains placeholders only. Never paste a real API key into source code, README files, or GitHub commits.

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — System architecture, module responsibilities, AI provider boundary, security principles, and extension points.
- [`docs/research-model.md`](docs/research-model.md) — Core domain model specifications, scientific integrity invariants, and research lifecycle state machines.
