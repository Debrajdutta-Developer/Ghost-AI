# GHOST AI — Scientific Research Domain Model

## 1. Epistemic Hierarchy & Integrity Rules

GHOST AI's domain model prevents the application and UI from conflating speculation with verified knowledge by separating five distinct epistemic classes:

| Epistemic Class | TypeScript Model | Meaning | Mandatory Guardrail |
| --- | --- | --- | --- |
| **FACT** | `FactStatement`, `Evidence` | Observable claim or established statement backed by a traceable source | Must include verifiable `source`, `reliability`, `timestamp`, and `limitations` |
| **HYPOTHESIS** | `Hypothesis` | Proposed, falsifiable explanation under investigation | Must define `falsificationCriteria`, bounded `confidence` (`0..1`), and `limitations`; cannot be marked `corroborated` without a `verificationId` |
| **EXPERIMENT** | `Experiment` | Controlled test performed to evaluate a hypothesis | Must include `reproducibility` metadata; `failed`/`aborted`/`invalidated` runs require `failureReason` and stay permanently tracked |
| **VERIFICATION** | `Verification` | Deterministic audit of evidence consistency and reproducible replications | `verified` status requires `reproducible = true`, `replicationCount >= 1`, and zero failed checks |
| **DISCOVERY** | `DiscoveryClaim` | Accepted scientific claim promoted into the discovery ledger | Cannot be created unless linked to a `verified` `Verification` meeting the replication threshold and a `corroborated` `Hypothesis` |

## 2. Core Entities

### `ResearchTask`
- **Fields**: `id`, `title`, `question`, `status`, `priority`, `createdAt`, `updatedAt`, `metadata` (`domain`, `createdBy`, `limitations`, optional `cybersecurityAuthorizationRef`, `tags`).
- **Lifecycle Transitions**:
  - `proposed` -> `active` | `blocked` | `archived`
  - `active` -> `under_verification` | `blocked` | `archived`
  - `under_verification` -> `completed` | `active` | `blocked`
  - `blocked` -> `active` | `archived`
  - `completed` -> `archived`
  - `archived` -> *(terminal)*

### `Hypothesis`
- **Fields**: `id`, `taskId`, `statement`, `falsificationCriteria`, `confidence`, `supportingEvidenceIds`, `contradictingEvidenceIds`, `status`, `verificationId?`, `limitations`, `createdAt`, `updatedAt`.
- **Invariants**:
  - An evidence ID cannot appear in both `supportingEvidenceIds` and `contradictingEvidenceIds`.
  - Transitioning to `corroborated` requires an explicit `verificationId` and must pass through `draft -> proposed -> under_test -> corroborated`.

### `Evidence`
- **Fields**: `id`, `taskId`, `hypothesisId?`, `source`, `claim`, `reliability` (`high | moderate | low | unverified`), `relationship` (`supporting | contradicting | neutral`), `timestamp`, `limitations`.
- **Invariants**:
  - Evidence with relationship `supporting` or `contradicting` must link to a `hypothesisId`.
  - Recording evidence via the workspace service updates the target hypothesis's supporting or contradicting references cleanly without duplicates.

### `Experiment`
- **Fields**: `id`, `taskId`, `hypothesisId`, `objective`, `methodology`, `inputs`, `expectedResult`, `actualResult`, `status`, `failureReason?`, `reproducibility` (`deterministic`, `seed?`, `environment`, `codeRevision`, `replicationCount`), `limitations`, `startedAt?`, `completedAt?`.
- **Lifecycle Transitions**:
  - `planned` -> `running` | `aborted`
  - `running` -> `succeeded` | `failed` | `aborted`
  - `succeeded` | `failed` | `aborted` -> `invalidated`
  - `invalidated` -> *(terminal)*
- **Invariants**:
  - `succeeded` requires `actualResult`, prohibits `failureReason`, and requires documented `limitations`.
  - `failed`, `aborted`, and `invalidated` require both `failureReason` and `limitations`.

### `Verification` & `DiscoveryClaim`
- **`Verification` Fields**: `id`, `taskId`, `targetType`, `targetId`, `method`, `evidenceIds`, `experimentIds`, `resultSummary`, `checks[]`, `reproducible`, `replicationCount`, `confidence`, `verifier`, `status`, `limitations`, `verifiedAt`.
- **Evaluation Logic (`evaluateHypothesisVerification`)**:
  1. Checks reliable supporting evidence (`high` or `moderate`) and verifies zero contradicting evidence.
  2. Tallies deterministic `succeeded` experiment replications against `minReplications` (default `2`) while surfacing any `failed`/`aborted` runs in limitations.
  3. Confirms explicit limitations are documented.
  4. Emits `rejected` if contradicting evidence exists, `needs_replication` if below replication threshold, `inconclusive` if evidence is insufficient, and `verified` only when every check passes.
- **Discovery Promotion (`acceptDiscoveryFromVerification`)**:
  - Enforces matching `hypothesisId` and `verificationId`, `verification.status === 'verified'`, `reproducible === true`, `replicationCount >= minReplications`, and `hypothesis.status === 'corroborated'`.

## 3. Research Lifecycle Flow

```
ResearchTask (proposed -> active)
   ├── Establish Baseline Facts (FACT)
   ├── Formulate Falsifiable Hypothesis (HYPOTHESIS: draft -> proposed -> under_test)
   ├── Record Supporting & Contradicting Evidence (FACT)
   ├── Execute Controlled Experiments (EXPERIMENT: planned -> running -> succeeded | failed)
   └── Run Verification Audit (VERIFICATION: pending -> verified | needs_replication | rejected | inconclusive)
          └── Only if VERIFIED & reproducible >= threshold:
                 Corroborate Hypothesis -> Accept DiscoveryClaim (DISCOVERY)
```
