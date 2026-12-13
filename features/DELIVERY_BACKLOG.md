# GHOST AI — Delivery Backlog

**Last reviewed:** 2026-12-13  
**Delivery strategy:** stabilize the existing research application first; activate Cloud-Mesh in staging only after owner-controlled infrastructure and credentials exist. Production changes require separate approval.

## P0 — Repository and staging readiness

### P0.1 Merge and reconcile documentation
- [x] Review PR #33 merge and reconcile the current-state and implementation records in a dedicated documentation branch.
- [x] Merge the documentation reconciliation PR after checking branch freshness, CI and conflicts (completed; release-state reconciliation is live on `main`).
- [x] Keep the canonical implementation register under `features/` and link current Cloud-Mesh state from `docs/personal-cloud-mesh-ai-os/CURRENT_STATE.md`.

**Verified 2026-12-13:** PR #33 is merged (squash commit `6f44e2a6`); main CI run #1119 passed. Render production GHOST AI is live and its health endpoint reports the source-snapshot database connected. Cloud-Mesh staging Worker `/healthz` and `/readyz` are healthy/ready. This does not activate Cloud-Mesh in production.

**Acceptance:** documentation links resolve; no contradictory deployment claims; all statuses cite evidence.

### P0.2 Worker deployment contract
- [ ] Inspect Worker entry point, auth middleware, database adapters and current Wrangler config.
- [ ] Define exact staging binding/secret names from source code (do not guess).
- [x] Add a staging-only root Wrangler configuration (`wrangler.jsonc`) and manual non-production deployment workflow (`.github/workflows/deploy-cloud-mesh-staging.yml`).
- [ ] Ensure deployment cannot target production by default.
- [ ] Keep `workers_dev`/routes and account identifiers explicit and reviewed.
- [ ] Add health/readiness tests: liveness may pass without dependencies; readiness must accurately report missing dependencies without leaking values.

**Acceptance:** staging deployment configuration and manual protected workflow are merged. Actual deployment remains blocked until owner configures the protected GitHub environment and staging Hyperdrive.

### P0.3 Owner-controlled staging infrastructure (BLOCKED)
- [ ] Owner creates Cloudflare Hyperdrive `ghost-ai-cloud-mesh-staging` pointing only to Neon `cloud-mesh-auth-poc`.
- [ ] Owner configures GitHub environment `cloud-mesh-staging` with secret `CLOUDFLARE_API_TOKEN` and variables `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_HYPERDRIVE_ID`.
- [ ] Owner creates a dedicated Cloud-Mesh staging Worker.
- [ ] Bind Hyperdrive using the exact binding expected by code (`HYPERDRIVE`).
- [ ] Add server-only staging secrets from source/config requirements.
- [ ] Configure staging OAuth apps and exact callback URLs after Worker URL exists.
- [ ] Configure a staging GitHub App and webhook with least-privilege repository permissions.

**Acceptance:** staging `/healthz` and `/readyz` responses are correct; no production database or unrelated Worker is used. Secrets are stored only in provider dashboards.

### P0.4 Authentication and tenant isolation
- [ ] Validate auth issuer/JWKS configuration and token audience/issuer/expiry.
- [ ] Test two distinct owners and cross-tenant read/write denial.
- [ ] Prove missing owner context returns no owner data.
- [ ] Verify transaction-local owner context resets safely with pooled connections.
- [ ] Test CORS/origin restrictions, CSRF posture, replay protection and rate limits.

**Acceptance:** automated staging tests prove tenant isolation, missing-context denial, expired-token rejection and safe error responses.

### P0.5 OAuth and credential vault
- [ ] Complete GitHub OAuth state + PKCE callback round trip.
- [ ] Complete Google OAuth state + PKCE callback round trip.
- [ ] Verify exact callback host/path, one-time state, expiry and replay rejection.
- [ ] Verify disconnect/revocation and credential deletion/retention policy.
- [ ] Test vault encrypt/decrypt, invalid ciphertext, key rotation and key versioning.
- [ ] Verify secrets never appear in logs, API responses or client bundles.

**Acceptance:** disposable staging accounts pass both OAuth flows; vault tests pass; disconnect leaves no usable grant.

### P0.6 GitHub security gate
- [ ] Configure GitHub App installation and webhook endpoint.
- [ ] Verify webhook signature, delivery replay, repository, workflow, ref and exact SHA.
- [ ] Dispatch only after explicit user approval and idempotency-key validation.
- [ ] Independently fetch the workflow run from GitHub API.
- [ ] Require successful run for the exact expected commit SHA.
- [ ] Test invalid signature, replay, wrong repository/workflow/ref, wrong SHA, cancelled/failed run and timeout.
- [ ] Ensure deployment workflow consumes only a verified result.

**Acceptance:** negative tests fail closed; only the exact expected SHA with independently verified success passes.

### P0.7 Read-only provider adapters
- [x] Wire GitHub profile, Google Drive backup inventory, Cloudflare Pages and Neon management read adapters into authenticated Worker capability routes.
- [x] Enforce provider identity, owner-scoped grant resolution and exact GitHub/Google OAuth scopes; Cloudflare/Neon API-token permissions remain constrained by the owner-issued token.
- [x] Add response normalization and secret/token redaction.
- [x] Add provider outage/timeout and malformed-response tests.

**Acceptance:** code-level capability registry exposes only read operations. GitHub is limited to the connected user's profile (read:user); Drive is limited to owner-tagged app-created backups (drive.file). Live staging account verification remains pending.

### P0.8 Backup and recovery validation
- [ ] Verify Drive OAuth and upload using staging only.
- [ ] Verify export allowlist and exclusion of grants, credentials, OAuth state and idempotency secrets.
- [ ] Test owner binding, retention limit, malformed snapshots, tampering and schema version mismatch.
- [ ] Perform a documented restore-validation drill; keep it validation-only.
- [ ] Design actual restore execution as a separate reviewed project with approval, dry-run, conflict handling, audit and rollback.

**Acceptance:** staging backup can be uploaded and validated; no database write occurs during validation.

### P0.9 Staging release gate
- [ ] Run typecheck, unit tests, Cloud-Mesh tests, DB integration tests and security checks.
- [ ] Run authenticated end-to-end staging tests.
- [ ] Record deployment SHA, migration state, test report, secret owner and rollback steps.
- [ ] Keep provider writes disabled.

**Acceptance:** all required checks pass; staging evidence is recorded; production remains untouched.

## P1 — Research intelligence product quality

### P1.1 Research workflow orchestration
- [ ] Connect problem decomposition, knowledge baseline, source discovery, evidence ledger, hypothesis, counter-hypothesis, experiment design, verification and report into a traceable workflow.
- [ ] Persist workflow state and resume interrupted research.
- [ ] Show evidence gaps and uncertainty.
- [ ] Add human review before promoting discovery claims.

**Acceptance:** an end-to-end research task produces a traceable report with source IDs, evidence ledger, counterarguments, limitations and review status.

### P1.2 Retrieval quality
- [ ] Run controlled network integration tests for pinned HTTPS retrieval.
- [ ] Add robust PDF/document extraction only with safe parsing and limits.
- [ ] Add source freshness, deduplication, canonicalization and publisher metadata.
- [ ] Evaluate claim-to-source entailment separately from citation identity/hash checks.
- [ ] Add retrieval evaluation dataset and regression suite.

**Acceptance:** every citation maps to a captured source; unsupported claims are flagged; retrieval fails closed for disallowed hosts.

### P1.3 Evidence graph and adjudication
- [ ] Link claims, evidence, sources, hypotheses and experiments.
- [ ] Track contradicting evidence and source quality.
- [ ] Add explicit adjudication states and reviewer rationale.
- [ ] Benchmark semantic verification against human-labelled examples.

**Acceptance:** graph can explain why a claim is supported, contradicted or unresolved; benchmark and regression thresholds are documented.

### P1.4 Model routing and evaluation
- [ ] Freeze model/provider configuration schema.
- [ ] Add per-task quality, latency and cost benchmarks.
- [ ] Compare default, advanced and reviewer outputs on held-out tasks.
- [ ] Measure calibration, citation validity, refusal quality and regression.
- [ ] Add safe provider outage/fallback tests.

**Acceptance:** model selection is reproducible and measured; model agreement is never labelled proof.

### P1.5 User experience and ingestion
- [ ] Audit current chat UI on mobile and desktop.
- [ ] Finish accessible upload states for supported file types.
- [ ] Add Drive picker only after OAuth scope review.
- [ ] Add voice only with clear consent, recording state and privacy controls.
- [ ] Add clear research progress, cancellation and retry behavior.

**Acceptance:** mobile flows are usable; unsupported files fail safely; users can see and control data ingestion.

## P2 — Sandboxed execution and advanced capabilities

### P2.1 Scientific compute sandbox
- [ ] Define isolated execution worker, quotas, timeouts and network policy.
- [ ] Add reproducible environment manifests and artifact hashes.
- [ ] Require approval for resource use and external side effects.
- [ ] Add cancellation, cleanup and audit.
- [ ] Start with non-sensitive benchmark/simulation tasks.

**Acceptance:** untrusted jobs cannot access secrets, host filesystem or arbitrary network; output is reproducible and attributable.

### P2.2 MCP/plugin system
- [ ] Define typed tool manifest and capability registry.
- [ ] Add per-user/provider scopes and consent.
- [ ] Validate tool inputs/outputs and treat external content as untrusted.
- [ ] Add revocation, audit and timeout handling.

**Acceptance:** no tool can execute without explicit capability grant; tool output cannot change system policy.

### P2.3 Memory and knowledge workspace
- [ ] Define project-scoped memory schema and provenance.
- [ ] Provide user-visible review, update, export and deletion controls.
- [ ] Enforce tenant isolation and retention policy.
- [ ] Keep training consent separate from ordinary product memory.

**Acceptance:** user can inspect and control stored knowledge; deletion is testable and tenant isolation is proven.

### P2.4 Model training and federated research
- [ ] Define data licensing/consent pipeline.
- [ ] Build isolated training and evaluation pipeline.
- [ ] Preserve dataset/model provenance and reproducibility.
- [ ] Treat current FedAvg as synthetic simulation only.
- [ ] Evaluate privacy, secure aggregation and malicious-client robustness before real enrollment.

**Acceptance:** no user data enters training without explicit informed consent; model release requires independent evaluation and human approval.

## P3 — Later ecosystem work
- [ ] Complete a separate GHOST OS feasibility and compatibility plan.
- [ ] Build a read-only user-space prototype before any installer/bootable image.
- [ ] Keep GHOST OS separate from GHOST AI release gates.
- [ ] Keep Nexus as a separate project.

## Current owner-dependent blockers (2026-12-13)

The repository and deployment checks do not complete account-owner actions. Still pending: Neon Auth sign-in; GitHub and Google OAuth consent/callback checks; live Cloudflare/Neon owner-token capability tests; two-owner tenant-isolation E2E; vault rotation/recovery; GitHub App/webhook E2E; Drive upload/checksum drill; mobile 390px visual QA; and implementation/testing of actual database restore. Keep each item open until there is direct test evidence. Restore validation is not a restore.

## Production activation — separate approval required

Production activation is not an automatic follow-up to staging success. It requires:
- explicit owner approval for the specific production change;
- separate production Hyperdrive, OAuth apps, GitHub App, webhook secret and vault key;
- reviewed least-privilege DB grants and RLS;
- read-only production rollout and health/tenant-isolation verification;
- rollback/reconciliation plan and recorded deployment SHA;
- provider write capabilities disabled until a further explicit approval.

## Never do
- Never paste secrets into chat, GitHub issues, commits or documentation.
- Never point staging at Neon production.
- Never modify unrelated Cloudflare Workers.
- Never enable provider writes before idempotency, audit, rollback and reconciliation tests.
- Never call restore validation a restore.
- Never mark a feature complete without test or deployment evidence.
