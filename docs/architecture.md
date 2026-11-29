# GHOST AI — System Architecture

## 1. Architecture Overview

GHOST AI is a modular TypeScript, React, Vite, and Express scientific research platform designed to enforce strict epistemic separation between factual evidence, proposed hypotheses, controlled experiments, independent verification, and accepted discoveries.

```
.
├── server.ts                         # Express API boundary, provider selection, Vite middleware/static hosting
├── docs/
│   ├── architecture.md               # System architecture, module boundaries, security, extension points
│   └── research-model.md             # Epistemic model, domain types, and lifecycle state machines
├── ghost-ai/                         # Preserved Milestone 1 Python 3.12+ foundational models & pytest suite
└── src/
    ├── main.tsx                      # React application entrypoint
    ├── index.css                     # Tailwind CSS v4 theme & scientific typography
    ├── types/
    │   └── domain.ts                 # Canonical TypeScript domain interfaces and domain error types
    ├── lib/
    │   ├── config/
    │   │   ├── client-config.ts      # Safe browser configuration (VITE_* only, never secrets)
    │   │   └── server-config.ts      # Server-only provider keys, model selection, PORT, etc.
    │   ├── security/
    │   │   └── policy.ts             # Defensive-only guardrails, secret detection, structured log redaction
    │   └── ai/
    │       ├── provider.ts           # Vendor-agnostic AIProvider interface and scientific schemas
    │       ├── gemini-provider.ts    # Server-only GeminiProvider (@google/genai)
    │       ├── freemodel-provider.ts # Server-only FreeModel OpenAI-compatible adapter
    │       └── http-provider.ts      # Client-side HttpAIProvider calling /api/ai/*
    ├── features/
    │   ├── research/                 # ResearchTask validation, lifecycle transitions, deterministic seed data
    │   ├── hypotheses/               # Hypothesis validation, evidence links, verification-gated corroboration
    │   ├── evidence/                 # Evidence provenance, reliability, supporting/contradicting validation
    │   ├── experiments/              # Experiment execution states, reproducibility specs, failure tracking
    │   └── verification/             # Deterministic VerificationEngine and Discovery promotion gate
    ├── components/                   # Focused, accessible UI panels and forms (zero domain rule duplication)
    └── app/
        ├── App.tsx                   # Top-level layout and view coordination
        └── useResearchWorkspace.ts   # Workspace state orchestrator calling feature services + AIProvider
```

## 2. Module Responsibilities

- **`src/types/domain.ts`**: Single source of truth for the TypeScript domain types (`ResearchTask`, `FactStatement`, `Hypothesis`, `Evidence`, `Experiment`, `Verification`, `DiscoveryClaim`) and typed error hierarchy.
- **`src/features/*`**: Pure, framework-independent domain services responsible for validating records, enforcing epistemic invariants, and controlling state transitions. Covered by deterministic unit tests (`node:test`).
- **`src/lib/ai/*`**: Isolates vendor-specific provider implementations behind the `AIProvider` interface. Application hooks and UI components depend solely on the HTTP client boundary.
- **`src/lib/config/*`**: Separates server-only provider secrets from non-secret browser settings (`VITE_*`).
- **`src/lib/security/policy.ts`**: Enforces defensive-only cybersecurity boundaries, rejects recognizable hardcoded API keys/private keys, requires authorization references for defensive cybersecurity tasks, and provides recursive log redaction.
- **`server.ts`**: Owns the selected server-side provider and exposes `/api/health`, `/api/ai/status`, and `/api/ai/analyze` with input validation and safe error propagation.
- **`src/components/*` & `src/app/*`**: Presentational React components and workspace hook rendering the epistemic layers without leaking business rules or vendor SDKs into the UI.

## 3. AI Provider Boundary

```
React UI -> useResearchWorkspace -> HttpAIProvider (fetch /api/ai/*)
                                             |
                                      Express server
                                             |
                                      AIProvider interface
                                       /             \
                              GeminiProvider     FreeModelProvider
                              (@google/genai)    (OpenAI-compatible
                                                  Chat Completions)
```

- The browser never imports provider SDKs and never receives `GEMINI_API_KEY` or `FREEMODEL_API_KEY`.
- `GHOST_AI_PROVIDER=gemini` selects Gemini; `GHOST_AI_PROVIDER=freemodel` selects FreeModel.
- FreeModel uses `https://freemodel.in/v1/chat/completions` with a Bearer token read only from `FREEMODEL_API_KEY`.
- `GHOST_AI_MODEL` must be an exact model ID supported by the selected provider. FreeModel model IDs can be discovered with `GET https://freemodel.in/v1/models`.
- All AI responses return an explicit `epistemicLabel` and are displayed as unverified proposals rather than established facts.

## 4. Security Principles

1. **Server-Only Secrets**: `GEMINI_API_KEY` and `FREEMODEL_API_KEY` are read exclusively by server configuration and never prefixed with `VITE_`.
2. **Input & Payload Validation**: `/api/ai/analyze` enforces JSON body size limits, domain/mode allowlists, string length bounds, and defensive-only content inspection before invoking the provider.
3. **Defensive-Only Research Policy**: Offensive hacking, malware, ransomware, exploit weaponization, and unauthorized access intents are rejected. Defensive cybersecurity research is restricted to authorized scope.
4. **No Hardcoded Credentials**: `assertNoHardcodedSecrets()` rejects recognizable key patterns in research records and prompts.
5. **Safe Error Handling**: Upstream errors map to safe HTTP statuses without returning upstream response bodies or provider credentials.

## 5. Future Extension Points

- **Persistence Layer**: Introduce a repository interface backed by a database adapter in a future milestone without changing feature validation logic.
- **Additional AI Providers**: Register new server-side `AIProvider` implementations and extend provider selection.
- **Sandboxed Execution Runner**: Connect experiment records to an isolated worker harness for reproducible test execution and artifact checksum capture.
- **Python Core Interoperability**: The Milestone 1 Python domain package mirrors the epistemic invariants and can serve future scientific compute workers.
