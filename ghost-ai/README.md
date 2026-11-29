# GHOST AI

> *"Explore the boundaries of human knowledge through rigorous research, evidence-based reasoning, experimentation and verification."*

GHOST AI is a modular Python research intelligence platform engineered for rigorous investigation across mathematics, physics and quantum computing, chemistry and biology, AI/ML, computer science, robotics and engineering, and defensive cybersecurity.

## Milestone 1 Scope

This initial milestone establishes the foundational data models, validation invariants, security guardrails, structured logging, and research history ledger—independent of external databases or paid APIs:

1. **Core (`ghost_ai.core`)**: Environment-based configuration (`GhostConfig`), shared domain enums (`ResearchDomain`), strict Pydantic base models, uncertainty/fact/assumption separation, structured JSON/text logging with secret redaction, and an immutable append-only `ResearchHistoryLog`.
2. **Research (`ghost_ai.research`)**: `ResearchTask` and `Hypothesis` models with falsifiability requirements, lifecycle transition enforcement, and verification-linked corroboration gates.
3. **Evidence (`ghost_ai.evidence`)**: `EvidenceRecord` and mandatory `EvidenceSource` provenance tracking, reliability tiers, and negative-result consistency rules.
4. **Experiments (`ghost_ai.experiments`)**: `ExperimentRecord` with deterministic `ReproducibilitySpec`, `SandboxPolicy` boundaries, and mandatory tracking for failed/aborted experiments.
5. **Verification (`ghost_ai.verification`)**: `VerificationResult`, `DiscoveryClaim`, and `VerificationEngine` ensuring unverified or non-reproducible hypotheses cannot be promoted to discoveries.
6. **Security (`ghost_ai.security`)**: `SecurityPolicy`, `SandboxPolicy`, defensive-only cybersecurity authorization (`CybersecurityAuthorization`), hardcoded-secret detection, and `HumanApprovalRecord` gating for sensitive or production changes.

## Requirements

- Python 3.12+
- `pydantic>=2.9,<3.0`
- `pytest>=8.3,<9.0` (development/testing)

## Setup & Running Tests

```bash
cd ghost-ai
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
pytest
```

## Documentation

See [`docs/architecture.md`](docs/architecture.md) for detailed design decisions, invariants, and module boundaries.
