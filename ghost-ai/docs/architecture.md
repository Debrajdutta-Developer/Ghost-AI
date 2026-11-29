# GHOST AI — Core Architecture (Milestone 1)

## 1. Architectural Principles

GHOST AI is designed around **epistemic separation** and **verifiable reproducibility**:

1. **Facts vs. Assumptions vs. Hypotheses**:
   - `FactStatement` requires an explicit `source_reference`.
   - `Assumption` records unverified premises alongside `rationale` and `impact_if_violated`.
   - `Hypothesis` requires explicit `falsification_criteria` and an `UncertaintyAssessment`.
2. **No Unverified Discoveries**:
   - A `Hypothesis` cannot enter `HypothesisStatus.CORROBORATED` without a `verification_id`.
   - `VerificationResult` with `VerificationStatus.VERIFIED` requires `reproducible=True`, `replication_count >= 1`, and all `VerificationCheck` entries passing.
   - `VerificationEngine.accept_discovery()` refuses to construct a `DiscoveryClaim` unless `VerificationStatus.VERIFIED`, `reproducible=True`, `replication_count >= min_replications_for_discovery`, and matching corroborated hypothesis linkage are satisfied.
3. **First-Class Tracking of Negative & Failed Results**:
   - `EvidenceType.NEGATIVE_RESULT` cannot be flagged as `supports_hypothesis=True`.
   - `ExperimentRecord` in `FAILED`, `ABORTED`, or `INVALIDATED` states requires a non-empty `failure_reason` and documented `limitations`. Failed experiments are surfaced in verification checks rather than silently dropped.
4. **Defensive-Only & Sandboxed Security Model**:
   - `SecurityPolicy` rejects offensive/malware/unauthorized-access intents and hardcoded secret patterns across validated models.
   - `ResearchDomain.CYBERSECURITY_DEFENSE` requires an explicit `CybersecurityAuthorization` scope and approval reference.
   - `SandboxPolicy` enforces strict non-network, non-shell execution bounds in `SandboxMode.STRICT`.
   - `HumanApprovalRecord` is enforced by `SecurityPolicy.authorize_operation()` for `SENSITIVE_OPERATION` and `PRODUCTION_CHANGE` classifications.

## 2. Package Layout

- `ghost_ai.core`: Shared models (`GhostBaseModel`, `ResearchDomain`, `FactStatement`, `Assumption`, `UncertaintyAssessment`), exceptions, environment-based `GhostConfig`, structured logging (`StructuredJSONFormatter` with secret redaction), and immutable `ResearchHistoryLog`.
- `ghost_ai.research`: `ResearchTask` and `Hypothesis` lifecycle models and transition state machines.
- `ghost_ai.evidence`: `EvidenceRecord`, `EvidenceSource`, and provenance validation.
- `ghost_ai.experiments`: `ExperimentRecord`, `ReproducibilitySpec`, and failure/metric validation.
- `ghost_ai.verification`: `VerificationResult`, `DiscoveryClaim`, and `VerificationEngine`.
- `ghost_ai.security`: `SecurityPolicy`, `SandboxPolicy`, `CybersecurityAuthorization`, and `HumanApprovalRecord`.

## 3. Configuration

All configuration is driven by environment variables (`GHOST_*`) parsed via `load_config()`:

| Variable | Default | Description |
| --- | --- | --- |
| `GHOST_ENV` | `development` | `development`, `testing`, `staging`, or `production` |
| `GHOST_LOG_LEVEL` | `INFO` | `DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL` |
| `GHOST_LOG_FORMAT` | `json` | `json` or `text` |
| `GHOST_SANDBOX_MODE` | `strict` | `strict` or `standard` |
| `GHOST_MIN_REPLICATIONS_FOR_DISCOVERY` | `2` | Minimum deterministic replications required (`1..100`) |
| `GHOST_REQUIRE_HUMAN_APPROVAL` | `true` | Must remain `true` when `GHOST_ENV=production` |
