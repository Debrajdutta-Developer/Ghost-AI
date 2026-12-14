# GHOST AI — Product Feature Catalog

**Product:** GHOST AI  
**Category:** Research intelligence platform with an approval-controlled cloud orchestration track  
**Status date:** 2026-12-11  
**Source of truth:** repository implementation, tests, migration records, and verified infrastructure—not roadmap language alone.

## 1. Product vision

GHOST AI is intended to help people investigate questions rigorously: decompose a problem, find permitted sources, distinguish facts from assumptions, form testable hypotheses, evaluate evidence, design reproducible experiments, and report uncertainty. It is more than a conventional chat interface.

The long-term product has two connected but separately releasable tracks:

1. **Research Intelligence Application** — user-facing AI, research workflows, evidence, citations, evaluation, and safe tool use.
2. **Personal Cloud-Mesh AI-OS (BYOC)** — an approval-controlled orchestration layer that coordinates a user's authorized cloud services. It is a cloud conductor, not a cloud landlord.

No feature may imply that a model's confidence, agreement between models, or a generated citation is proof.

## 2. Unified intelligence experience

### 2.1 Automatic task understanding
- Classify greetings, conversation, questions, research, hypotheses, experiments, evidence analysis, verification, coding, and defensive cybersecurity.
- Select an appropriate workflow and model tier server-side.
- Keep authorization separate from intent/persona classification.
- Avoid asking users to choose a persona for every request.

**Target roles/work styles:** conversational assistant, professor/tutor, researcher, developer/engineer, designer/prototyper, and authorized defensive-security analyst.

### 2.2 AI provider independence
- Server-side provider interface; UI does not depend on a vendor SDK.
- Support configured providers such as Gemini and FreeModel.
- Default/advanced model routing for task complexity.
- Optional independent reviewer/second opinion.
- Graceful fallback, timeouts, model availability checks, and sanitized errors.
- Expose disagreement as a review signal—not consensus or verification.

### 2.3 User experience
- Clean, responsive chat/workspace interface.
- Message composer with text entry and send.
- File/image/video/document upload and Google Drive selection as supported integrations mature.
- Voice input/output as a separately gated capability.
- Minimal mode controls; task routing should be automatic where safe.
- Research outputs should be structured and readable, with source/evidence references.
- Accessible keyboard, mobile, loading, error, and empty states.

## 3. Research intelligence engine

### 3.1 Research lifecycle
1. Problem decomposition: objective, scope, constraints, sub-questions, success criteria.
2. Knowledge baseline: supplied facts, background knowledge, assumptions, unknowns.
3. Source discovery: locate permitted scholarly, primary, and reference sources.
4. Evidence ledger: supporting, contradicting, and neutral evidence with provenance and limitations.
5. Hypothesis generation: falsifiable alternatives, confidence rationale, rejection criteria.
6. Counter-hypothesis review: competing explanations, confounders, disconfirming evidence.
7. Experiment design: controls, variables, baselines, datasets, metrics, replication, reproducibility and safety limits.
8. Sandboxed experiment execution: approved, bounded jobs with inputs, code revision, environment and artifact hashes.
9. Independent verification: separate checks, reviewers, tests or formal methods.
10. Research report: conclusions, evidence, uncertainty, limitations, failures and next steps.
11. Discovery gate: promotion only after reproducible evidence and required human review.

### 3.2 Epistemic data model
- Fact statements and their provenance.
- Hypotheses with falsifiability and lifecycle state.
- Evidence records with source, reliability, direction and limitations.
- Experiments with protocol, variables, controls, results and failure tracking.
- Verification records and reproducibility evidence.
- Discovery claims with an explicit approval/promotion gate.
- Contradictory evidence and failed experiments must not be silently discarded.

### 3.3 Source discovery and retrieval
- Public scholarly metadata discovery (OpenAlex and Crossref).
- General-reference discovery (Wikipedia).
- Optional additional search providers; paid search must not be a hard dependency.
- Exact-host allowlist for live HTTPS retrieval.
- Safe URL validation, DNS/IP protections, bounded response size and timeout.
- Provenance metadata, immutable source snapshots, SHA-256 integrity checks.
- Citation ID validation and source-to-claim traceability.
- Search results are leads; snippets alone are not evidence.
- Retrieval is opt-in and disabled unless operator policy and exact allowed hosts are configured.

### 3.4 Evidence analysis and verification
- Supporting/contradicting/neutral evidence.
- Evidence gaps, source reliability, date and limitations.
- Counterarguments and alternative explanations.
- Citation identity/integrity checks.
- Semantic entailment checks and independent verification are distinct from hash integrity.
- Confidence calibration and explicit uncertainty.
- No fabricated sources or unsupported claims.

### 3.5 Experiments and scientific computing
- Reproducible experiment specifications.
- Sandboxed execution with quotas, timeouts and artifact provenance.
- Python/scientific compute workers and benchmark harness.
- Simulation, evaluation and regression tracking.
- Human approval before consequential or resource-intensive execution.
- Physical hardware/robotics workflows remain advisory/research-only unless a separately reviewed safety case exists.

## 4. Knowledge, memory and learning

- User-controlled, project-scoped knowledge and memory.
- Approved-document retrieval with tenant/user isolation.
- Versioned knowledge snapshots, retention and deletion controls.
- Citations linked to stored source records.
- Optional teacher-model outputs treated as untrusted candidate explanations.
- Student-model research only from licensed, public-domain, owned, or explicitly consented data.
- Dataset provenance, license, consent, quality labels and reviewer decisions.
- Frozen held-out evaluations, safety tests, regression tests, human release approval and rollback.

## 5. Model research and federated learning

- Candidate student model training and evaluation in isolated experiments.
- Model/version registry and reproducible artifact provenance.
- Synthetic federated-learning simulation as research only.
- Future real federated learning requires opt-in enrollment, revocation, secure aggregation, privacy/utility measurement, malicious-client evaluation and no raw participant-data exposure.
- Federated learning alone is not a privacy guarantee.
- No private prompt scraping, hidden-reasoning extraction, proprietary weight extraction, or unconsented conversation training.

## 6. Defensive cybersecurity

Permitted product scope:
- Defensive architecture review and threat modeling.
- Secure configuration and hardening guidance.
- Detection engineering, log analysis and incident triage.
- Vulnerability understanding and remediation planning.
- Authorized lab exercises with explicit scope and isolated environments.

Required controls:
- Deny by default without trusted identity and explicit server-side scope.
- Per-tool authorization, tenant isolation, audit and revocation.
- Human approval for consequential changes.
- No offensive intrusion, credential theft, persistence, evasion, malware deployment or weaponization.

## 7. Personal Cloud-Mesh AI-OS (BYOC)

### 7.1 Product rule
**Cloud Conductor, not Cloud Landlord.** GHOST AI coordinates infrastructure explicitly connected and authorized by the user. It must not claim ownership of, or silently provision into, user infrastructure.

### 7.2 Provider targets
- GitHub: repository metadata, reviewed workflow dispatch and verified execution evidence.
- Cloudflare: Workers/Pages/Hyperdrive management through scoped integrations.
- Neon: database/project metadata and controlled database connectivity.
- Google Drive: user-authorized backup storage.
- Future providers through a stable `CloudProvider` adapter interface.

### 7.3 Core control-plane capabilities
- Provider registry and capability scopes.
- OAuth 2.0 authorization with state and PKCE.
- Server-side encrypted credential vault and rotation.
- Durable task state machine, idempotency and quotas.
- Human approval gates.
- Provider execution audit trail.
- Signed webhook verification and independent CI run verification.
- Exact commit SHA binding for deployment/security-gate decisions.
- Backup export, owner binding, version retention and restore validation.
- Rollback/reconciliation plans.
- Read-only access first; provider writes disabled until safety gates pass.

### 7.4 Cloud operations lifecycle
1. User connects provider.
2. System verifies identity and granted scopes.
3. User requests a task.
4. Planner creates a bounded task plan and declares required capabilities.
5. User approves consequential actions.
6. Executor runs an idempotent operation.
7. Independent verifier checks provider result.
8. Audit event and artifact references are stored.
9. Failure triggers safe stop and a documented rollback/reconciliation path.

## 8. Integrations and interface extensions
- MCP/plugin registry with explicit per-tool scopes.
- Google Drive file picker and backup integration.
- GitHub repository and Actions integration.
- Cloudflare and Neon provider adapters.
- Document/image/video ingestion with file-type, size and malware-safety controls.
- Voice interface with consent and clear recording controls.
- Notifications for approvals, task progress, and failures.

## 9. Operations, reliability and security
- Server-only secrets; never expose credentials to browser bundles.
- Least privilege, RLS and transaction-local owner context.
- Authentication, authorization, CSRF/origin protections where applicable.
- Rate limits, quotas, request size limits and timeouts.
- Prompt-injection-resistant treatment of retrieved content as untrusted data.
- Structured redacted logs and durable audit events.
- Health/readiness checks that do not disclose secrets.
- CI type-check, unit/integration tests, dependency and security checks.
- Staging-first deployment, protected production approval and rollback.
- Backup restore drills and disaster-recovery evidence.
- Cost and latency budgets, observability and service-level targets.

## 10. Separate ecosystem track: GHOST OS
GHOST OS is a separate Linux-based computing ecosystem, not a Linux replacement. It preserves upstream kernel, drivers, systemd, desktop protocols and application compatibility. Current status is architecture/roadmap only; no bootable image or installer is claimed. Its implementation must not block delivery of the GHOST AI application.

## 11. Explicit non-goals
- Not a claim of AGI or guaranteed scientific discovery.
- Not a universal unrestricted web crawler.
- Not a replacement for peer review, professional judgment or human approval.
- Not an autonomous cloud administrator with unrestricted credentials.
- Not an offensive cyber operations platform.
- Not a real federated network until opt-in participants and security/privacy controls are independently verified.
