# Architecture Decision Records

This file records accepted decisions. Change a decision only with a dated rationale and migration plan.

## ADR-001 — Build Cloud-Mesh as an additive GHOST AI module

**Status:** Accepted  
**Decision:** Keep GHOST AI's research-intelligence core and existing chat interface. Add Cloud-Mesh as a separately bounded capability module and route.  
**Reason:** Avoid destabilizing existing research, source retrieval, evidence, and verification work.  
**Rejected:** Replacing the repository with a new generic chatbot or rewriting the existing UI.

## ADR-002 — Separate control plane from execution plane

**Status:** Accepted  
**Decision:** Workers handle short-lived control-plane APIs. User GitHub Actions performs code installation, builds, tests, and security scans.  
**Reason:** Workers are not general Linux runners and have strict CPU/runtime constraints.  
**Rejected:** Running Semgrep, Gitleaks, OSV-Scanner, Playwright, or arbitrary shell jobs inside Workers.

## ADR-003 — GitHub Actions is the first BYOC execution substrate

**Status:** Accepted  
**Decision:** Use the user's authorized GitHub repository and Actions runner for the first build/test/security workflow.  
**Reason:** It provides a user-owned, auditable execution boundary and avoids central compute hosting.  
**Guardrails:** Least-privilege workflow permissions, no deployment secrets in untrusted PR jobs, exact SHA/run verification, protected deployment environment, explicit user approval.

## ADR-004 — Better Auth + Neon is the initial identity candidate

**Status:** Accepted for evaluation; implementation not started  
**Decision:** Evaluate Better Auth with Neon PostgreSQL to avoid a second auth database vendor in the MVP.  
**Caveat:** This is not yet integrated or verified. Validate current Better Auth compatibility, schema/migration behavior, session security, OAuth callback handling, and Neon connection pooling before implementation.  
**Rejected for initial MVP:** Adding Supabase Auth solely for application login while keeping Neon as the main database.  
**Note:** GitHub/Google resource authorization remains separate from app sign-in.

## ADR-005 — Reuse Neon carefully; do not mutate production schema during planning

**Status:** Accepted  
**Decision:** First evaluate a dedicated `cloud_mesh` schema versus a separate Neon project. Keep GHOST AI source snapshots isolated. Use disposable branch migrations and a restricted runtime role.  
**Reason:** Current Neon project contains the GHOST AI source-snapshot table; Cloud-Mesh tables and auth sessions are not present.  
**Required before production:** Backup, restore test, ownership/RLS or tenant-isolation review, grants review, migration diff, explicit user approval.

## ADR-006 — Provider adapters are capability-based

**Status:** Accepted  
**Decision:** Every connector publishes a fixed, versioned capability registry with schemas, scopes, risk levels, and approval requirements.  
**Reason:** A generic tool proxy would create excessive privilege and arbitrary-action risks.  
**Rejected:** Letting an LLM construct arbitrary URLs, SQL, shell commands, or provider API calls.

## ADR-007 — Security results require independent verification

**Status:** Accepted  
**Decision:** Verify GitHub Actions webhook signatures where used and re-fetch workflow run, job, repository, workflow identity, conclusion, and commit SHA through GitHub API.  
**Reason:** Webhooks may be replayed, duplicated, delayed, or mismatched.  
**Deployment invariant:** Deploy only the exact tested commit SHA.

## ADR-008 — Explicit approval for consequential external actions

**Status:** Accepted  
**Decision:** Repository writes, provider resource creation, production deployment, and data export require clear user authorization.  
**Reason:** Natural-language intent is not a blanket grant of authority.  
**Idempotency:** Every write task has an idempotency key and a durable task state.

## ADR-009 — No unlimited-free-cloud claim

**Status:** Accepted  
**Decision:** Display quotas, limits, usage uncertainty, provider suspension/cold-start state, and fallback status.  
**Reason:** Free tiers change and can suspend or throttle resources.  
**Rejected:** Promising unlimited free compute, storage, inference, or uptime.

## ADR-010 — One complete Magic Loop before four complete modes

**Status:** Accepted  
**Decision:** Phase-1 proves one Bengali/Banglish goal-to-deployed-app workflow with a security gate and Drive backup.  
**Reason:** A complete, repeatable vertical slice validates the category better than four incomplete mode demos.  
**Deferred:** Full Student, Public, and Cybersecurity workspaces; GPU orchestration; 3D/video pipeline; sandbox detonation.
