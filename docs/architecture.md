# GHOST AI — System Architecture

## 1. Architecture Overview

GHOST AI is a modular TypeScript, React, Vite, and Express scientific research platform designed to enforce strict epistemic separation between factual evidence, proposed hypotheses, controlled experiments, independent verification, and accepted discoveries.

```
.
├── server.ts                         # Express server: API boundary, Vite middleware (dev), static dist/ (prod)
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
    │   │   └── server-config.ts      # Server-only environment configuration (GEMINI_API_KEY, PORT, etc.)
    │   ├── security/
    │   │   └── policy.ts             # Defensive-only guardrails, secret detection, structured log redaction
    │   └── ai/
    │       ├── provider.ts           # Vendor-agnostic AIProvider interface and scientific schemas
    │       ├── gemini-provider.ts    # Server-only GeminiProvider (@google/genai)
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

- **`src/types/domain.ts`**: Single source of truth for the TypeScript domain types (`ResearchTask`, `FactStatement`, `Hypothesis`, `Evidence`, `Experiment`, `Verification`, `DiscoveryClaim`) and typed error hierarchy (`DomainValidationError`, `ScientificIntegrityError`, `StateTransitionError`, `SecurityPolicyError`).
- **`src/features/*`**: Pure, framework-independent domain services responsible for validating records, enforcing epistemic invariants, and controlling state transitions. Covered directly by deterministic unit tests (`node:test`).
- **`src/lib/ai/*`**: Isolates vendor-specific AI SDK usage behind the `AIProvider` interface. Application hooks and UI components depend solely on `AIProvider`.
- **`src/lib/config/*`**: Separates server-only secrets (`server-config.ts`) from non-secret browser settings (`client-config.ts`).
- **`src/lib/security/policy.ts`**: Enforces defensive-only cybersecurity boundaries, rejects recognizable hardcoded API keys/private keys, requires explicit authorization references for `cybersecurity_defense` tasks, and provides recursive log redaction (`redactSensitiveFields`).
- **`server.ts`**: Express runtime owning the server-side `GeminiProvider` instance and exposing `/api/health`, `/api/ai/status`, and `/api/ai/analyze` with strict input validation and safe error propagation.
- **`src/components/*` & `src/app/*`**: Presentational React components and workspace hook rendering the epistemic layers without leaking business rules or vendor SDKs into the UI.

## 3. AI Provider Boundary

```
React UI -> useResearchWorkspace -> AIProvider (interface)
                                       │
                        [Browser] HttpAIProvider (fetch /api/ai/*)
                                       │ HTTP JSON (validated)
                        [Server]  server.ts -> AIProvider (interface)
                                                   │
                                            GeminiProvider (@google/genai)
```

- Browser bundles **never** import `@google/genai` and **never** receive `GEMINI_API_KEY`.
- Adding another model provider (e.g., local model server or alternative vendor API) requires only implementing `AIProvider` on the server and selecting it in `server.ts` based on `GHOST_AI_PROVIDER`.
- All AI responses return an explicit `epistemicLabel` (`HYPOTHESIS_PROPOSAL`, `EVIDENCE_CRITIQUE`, or `EXPERIMENT_DESIGN`) and are displayed as unverified proposals rather than established facts.

## 4. Security Principles

1. **Server-Only Secrets**: `GEMINI_API_KEY` is read exclusively from `process.env` in `src/lib/config/server-config.ts` and never prefixed with `VITE_`.
2. **Input & Payload Validation**: `/api/ai/analyze` enforces JSON body size limits (`64kb`), domain/mode allowlists, string length bounds, and defensive-only content inspection before invoking the AI provider.
3. **Defensive-Only Research Policy**: Offensive hacking, malware, ransomware, exploit weaponization, and unauthorized access intents are rejected at both the domain layer and server API boundary. `cybersecurity_defense` tasks require an explicit authorization reference.
4. **No Hardcoded Credentials**: `assertNoHardcodedSecrets()` rejects recognizable key patterns in research tasks, hypotheses, evidence, and experiment methodologies.
5. **Safe Error Handling**: Upstream AI errors are propagated with clear HTTP statuses (`400`, `403`, `502`, `503`) without leaking secrets or fabricating synthetic model output.

## 5. Future Extension Points

- **Persistence Layer**: Introduce a repository interface (`ResearchRepository`) backed by a database adapter in a future milestone without changing `src/features/*` validation logic.
- **Additional AI Providers**: Register new server-side `AIProvider` implementations in `src/lib/ai/` via `GHOST_AI_PROVIDER`.
- **Sandboxed Execution Runner**: Connect `Experiment` records to an isolated worker harness for automated reproducible test execution and artifact checksum capture.
- **Python Core Interoperability**: The Milestone 1 Python 3.12+ domain package in `ghost-ai/` mirrors the same epistemic invariants and can serve future scientific compute workers.
