# Verified Current State

**Inspection date:** 2026-12-10  
**Repository:** `Debrajdutta-Developer/Ghost-AI`  
**Default branch:** `main`  
**Observed main commit:** `5ee28eef7bfc29f27f7e4b8c01c5edc7e626dca3`  
**Cloud-Mesh implementation status:** Not started. This dossier is documentation only.

> This file records observed state, not intended state. Re-check all live systems before implementation because deployments, provider plans, and branches can change.

## 1. GitHub repository

- Existing product is GHOST AI, a React + TypeScript + Vite frontend with an Express server.
- Existing research intelligence includes intent routing, model provider abstraction, source retrieval, citation integrity, evidence graphs, human approval primitives, and a preserved Python learning/research subproject.
- Existing directories include `src/`, `ghost-ai/`, `os/`, and `docs/`.
- The repository already has a continuity file at `docs/PROJECT_STATE.md`; it must be updated after each completed task.
- Main branch protection was observed as disabled. Do not treat direct pushes to main as safe.
- Existing chat UI is intended to remain unchanged. New Cloud-Mesh capability should be introduced as an additive module and routed workspace, not by replacing the existing composer.

### Open live-data PR

- PR: [#8 — keyless live news and weather APIs](https://github.com/Debrajdutta-Developer/Ghost-AI/pull/8)
- Branch: `feature/live-news-weather-api`
- Latest observed head: `777ff9f00e9d7e210cfc3cbd09fb6e591b154259`
- State: open, draft, not merged.
- It adds GDELT news and Open-Meteo weather APIs/panel and automatic current-data context.
- It must not be treated as deployed production code.

### PR #8 CI observation

Workflow run [48475958824](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48475958824):
- TypeScript validation: success.
- `postgres-approval-integration`: success.
- `python-learning`: success.
- `gpt-candidate`: success.
- `validate`: failure in Unit and API tests; production build was skipped.
- Test summary: 184 total, 181 passed, 1 failed, 2 skipped.
- Failed test: `research questions automatically discover web results and retrieve only exact allowlisted hosts` in `src/lib/ai/server.test.ts`.
- Failure: expected fetch count 1, actual 3. The new automatic live-data fetches appear to affect the test's mocked fetch counter. Confirm the precise cause in the current diff before changing the test or implementation.
- Do not mark PR #8 green until a new run for the latest head SHA succeeds.

## 2. Render production service

Observed service:
- Name: `ghost-ai`
- URL: https://ghost-ai-omkf.onrender.com
- Plan: Free
- Runtime: Node.js web service
- Connected repository: `Debrajdutta-Developer/Ghost-AI`
- Deployment branch: `main`
- Auto-deploy: enabled on commit
- Region: Singapore
- Current observed live deployment commit: `5ee28eef7bfc29f27f7e4b8c01c5edc7e626dca3`
- Latest observed deployment status: `live`
- Actual configured start command: `npx tsx server.ts`
- Actual configured build command: `npm install && npm run build`
- Service was not suspended at inspection.
- Render service's configured health-check path was empty, while repository `render.yaml` declares `/api/health`. This is a configuration mismatch to review; do not modify production settings without approval.

Environment variable names observed (values were not retrieved):
- `FREEMODEL_ADVANCED_API_KEY`
- `FREEMODEL_DEFAULT_API_KEY`
- `GHOST_AI_COMPLEX_MODEL`
- `GHOST_AI_MODEL`
- `GHOST_AI_PROVIDER`
- `GHOST_AI_REVIEW_MODEL`
- `GHOST_SANDBOX_MODE`
- `GHOST_SEMANTIC_EVIDENCE_ENABLED`
- `GHOST_SOURCE_SNAPSHOT_DATABASE_URL`
- `GHOST_SOURCE_SNAPSHOT_RETENTION_DAYS`
- `NODE_ENV`

No environment variable values or secrets were read or recorded.

## 3. Neon production database

Observed project:
- Name: `Ghost-AI`
- PostgreSQL version: 18
- Region: `aws-ap-southeast-1`
- Only observed branch: `main`
- Branch state: ready at the time of inspection; compute endpoint was idle/suspended (scale-to-zero state).
- Logical size observed: approximately 32 MB.
- Project storage limit reported by project metadata: 1 GiB.

Observed application tables in schema `public`:
- `ghost_source_snapshots`

Observed table columns:
- `source_id`
- `version`
- `title`
- `locator`
- `publisher`
- `published_at`
- `retrieved_at`
- `expires_at`
- `rights_basis`
- `content_sha256`
- `content`
- `created_at`

Observed row count in `ghost_source_snapshots`: 0.

### Approval storage gap

The repository contains migration `docs/migrations/001_human_approval.sql` and a PostgreSQL approval repository implementation. However:
- The live Neon schema inspection returned only `public.ghost_source_snapshots`.
- No `ghost_approval_requests` or `ghost_approval_audit_events` tables were present.
- Render's observed environment-variable names did not include `GHOST_APPROVAL_DATABASE_URL`.
- Therefore persistent approval storage is not configured on the observed Render service. Approval routes are expected to fail closed when the store is absent.

Do not apply the approval migration automatically. First design a safe migration plan, backup/restore verification, role privileges, and explicit user approval.

## 4. Existing app architecture and configuration

- Frontend: React 19 + TypeScript + Vite.
- Server: Express 4, running in the same Node service as the frontend.
- Database client: `pg`.
- AI providers: Gemini and FreeModel behind a server-side provider boundary.
- FreeModel base URL: `https://freemodel.in/v1`.
- Browser calls server API; provider credentials are intended to remain server-side.
- Python subproject `ghost-ai/` contains learning, benchmark, evidence, and worker-protocol foundations; it is not a deployed inference service.
- `render.yaml` declares `npm start`, while the actual Render service currently uses `npx tsx server.ts`. Review before changing either.
- README contains historical statements that need reconciliation with the current deployment state and current integrations. In particular, Drive OAuth/Picker is not implemented in the existing GHOST AI baseline.

## 5. Cloud-Mesh baseline

None of the following have been implemented in the existing repository as of this inspection:
- Better Auth.
- Cloud-Mesh OAuth connector vault.
- GitHub repository provisioning/automation for arbitrary user-owned repositories.
- CloudProvider adapter registry.
- MCP capability router for BYOC providers.
- Cloud-Mesh task ledger.
- GitHub Actions security-gate template for generated user projects.
- Cloudflare Pages deployment adapter.
- Google Drive backup adapter.

## 6. Inspection actions completed in this session

- Read GitHub main tree and repository README, package manifest, Render blueprint, server entry point, architecture and project-state documents.
- Read the approval router/repository and source-snapshot repository/migration.
- Inspected Render service configuration, recent deployments, environment variable names, and recent logs.
- Inspected Neon project, branch, endpoint, table list, table columns, and snapshot row count using read-only queries.
- Inspected PR #8 metadata and the failing GitHub Actions job logs.
- No application code, production configuration, environment variable, database schema, database row, or deployment was modified.


## 7. Revised Architecture v1.1 update — 2026-12-10

The authoritative v1.1 specification is now recorded in:
- `REVISED_ARCHITECTURE_V1.1.md`
- `DECISIONS_V1.1.md`
- `ROADMAP_V1.1.md`
- `MVP_ACCEPTANCE_V1.1.md`

It incorporates independent GitHub API verification after webhook receipt, Better Auth lifecycle requirements, protected deployment secrets, server-enforced /admin RBAC, checksum-verified secret-free Drive backup, idempotency, quota-aware consent-preserving fallback, and verified-release rollback. It also clarifies that Workers + Hono is the target Cloud-Mesh control plane; the existing Render + Express deployment has not migrated.

### Current CI blocker
PR #9's latest observed run at the time of this update is run `48481155213`, conclusion `failure`. The same pre-existing test fails as in PR #8: `src/lib/ai/server.test.ts`, test “research questions automatically discover web results and retrieve only exact allowlisted hosts”, expected fetch count 1, actual 3. The documentation-only changes did not introduce this failure; it must be fixed in the live-data feature branch with a meaningful regression-safe change, not by weakening the assertion.


## 8. Initial Cloud-Mesh core foundation — 2026-12-10

A first isolated runtime foundation now exists on branch `feature/cloud-mesh-core-foundation`, proposed in [PR #11](https://github.com/Debrajdutta-Developer/Ghost-AI/pull/11). It is stacked on the test-fix branch from PR #10 and is not merged.

Added under `src/cloud-mesh/core/`:
- `types.ts` — task, provider grant, quota, capability, and idempotency domain contracts.
- `task-state-machine.ts` — explicit approval-aware lifecycle transitions; approval transition requires an explicit approval flag.
- `capability-registry.ts` — versioned registry, input validation, user/provider/scope/expiry checks, and approval enforcement for writes/high-risk actions.
- `idempotency-ledger.ts` — ledger interface and in-memory test/development adapter. This is not production persistence; a transactional Neon adapter is still required.
- `quota-scheduler.ts` — authorized capability/quota selection; fallback requires explicit data-transfer approval; unknown quota requires acceptance.
- unit tests for the above and exports in `index.ts`.

PR #11 currently has no provider API integration, Workers runtime, Better Auth, Neon migration, OAuth vault, Pages deployment, or Drive backup. It does not change Render or production Neon.

## 9. CI regression repair

[PR #10](https://github.com/Debrajdutta-Developer/Ghost-AI/pull/10) fixes a pre-existing incorrect test expectation. The implementation queries three independent discovery providers (OpenAlex, Crossref, Wikipedia), but the test asserted one call and two results despite fixtures for all three. The revised test asserts all three exact hosts and three discovered results while preserving the exact-host allowlist retrieval assertions.

Latest verified run for PR #10 head `e49270dac1439b17625c7d2ce57ced6d1121105d`: success, run [48482767614](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48482767614). Re-check newer head/run before treating PR #10 as current.


## 10. Latest CI verification — 2026-12-10

- PR #10 latest observed head: `e49270dac1439b17625c7d2ce57ced6d1121105d`; run [48482767614](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48482767614) completed successfully.
- PR #8 latest observed head: `0d884e0e6ad4248b41cad6f1f7b35235035736e2`; runs [48482775490](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48482775490) and [48482768085](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48482768085) completed successfully.
- PR #11 core foundation head: `4e4abba07b177e1788f2924cd2e94544d6e40222`; run [48483037821](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48483037821) completed successfully, including validate, Python learning, GPT candidate, and PostgreSQL approval integration jobs.
- PR #9 latest observed documentation head: `14f4de69e7de44ed684ad56f118678d03512d225`; run [48483179805](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48483179805) was in progress at the time of inspection. Re-check before reporting final status.

All four PRs remain open/draft and unmerged. PR #11 is stacked on PR #10's branch; retarget it to main after PR #10 is merged. No production deployment or Neon migration has occurred.


## 11. Cloud-Mesh Workers control-plane scaffold — 2026-12-10

A follow-on implementation is proposed in [PR #12](https://github.com/Debrajdutta-Developer/Ghost-AI/pull/12), based on the isolated core foundation in PR #11.

- Branch: `feature/cloud-mesh-worker-control-plane`
- Latest observed head: `5129612bca0e318a7d5cdb96a810f95871dc4a1a`
- Runtime: Cloudflare Workers + Hono, local-only Wrangler config.
- Added minimal `/healthz`, fail-closed `/readyz`, disabled `POST /api/v1/tasks`, exact-origin CORS, security headers, no-store caching, generated request IDs, and sanitized errors.
- Added Worker tests to the main `npm test` suite.
- Latest observed workflow run for this exact head: [48485848296](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48485848296), still in progress at documentation update time. Re-check before claiming success.
- PR #12 is open/draft/unmerged. No production routes, bindings, secrets, Render changes, Neon schema/data changes, or deployment.
- Better Auth, Neon durable storage, OAuth vault, GitHub Actions verification, Pages deployment, and Drive backup remain unimplemented.


## 12. Managed Auth, durable task storage, and approval API — 2026-12-10

Follow-on implementation is in [PR #12](https://github.com/Debrajdutta-Developer/Ghost-AI/pull/12), branch `feature/cloud-mesh-worker-control-plane`, based on PR #11's core foundation.

- Latest observed head: `a49333398c53685e3e5cff6df8b03224a4e0065a`.
- A disposable Neon branch `cloud-mesh-auth-poc` (`br-summer-butterfly-bidqw4b6`) was created from `main`; Managed Better Auth is enabled there only, with its own `neon_auth` schema.
- Worker JWT validation uses `jose`, Managed Auth's public JWKS, HTTPS-only URLs, EdDSA algorithm restriction, issuer-origin validation, and the verified `sub` claim.
- Added PostgreSQL migration for `cloud_mesh.tasks`, `task_events`, and `idempotency_records`, with forced RLS policies.
- Added transactional task repository and idempotency ledger. Every operation sets transaction-local `cloud_mesh.user_id`; RLS scopes records to that identity.
- Added a guarded migration runner requiring `CLOUD_MESH_ALLOW_MIGRATION=true` and rejecting `NODE_ENV=production`.
- Added authenticated task routes: create planned task, read own task, submit for approval, and approve only through an explicit confirmation route.
- No provider execution is enabled. Provider grant checks, quota-aware scheduling at runtime, external idempotent writes, CI-gated deployment, and verification remain unfinished.
- Latest observed workflow run for the exact head: [48487042667](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48487042667), queued/in progress at this update. Verify its final conclusion before calling the increment green.
- No production Neon `main` schema/data changes, Render changes, secrets committed, or deployment.


### PR #12 verification update

- Exact head `a49333398c53685e3e5cff6df8b03224a4e0065a` completed CI successfully.
- Run [48487042667](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48487042667): all jobs passed, including validate/build, Python learning, GPT candidate, PostgreSQL migration, idempotency/RLS integration, task repository integration, and backup/restore verification.
- PR #12 remains draft/open and based on PR #11. No merge or deployment.


### GitHub Actions security-gate verifier — 2026-12-10

- Added a pure verifier for signed GitHub `workflow_run` completion events.
- It verifies raw-body HMAC-SHA256, then correlates repository, run ID, workflow ID, push event, success conclusion, and exact expected commit SHA.
- A second function independently fetches the run from GitHub's Actions API and validates the same fields.
- Tests cover signature failure, wrong event, wrong SHA, unsuccessful/non-push runs, API mismatch, and API errors.
- This is not yet connected to a webhook route, expected-run database record, GitHub App token issuer, or deployment controller.
- Latest code head: `d4ef61f10bf63b6b2159d9139e0a900a262d6d7c`. CI run [48487513833](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48487513833) had validate, Python learning, and GPT candidate jobs successful; PostgreSQL integration job was still running at the time of this update.


### GitHub Actions verifier CI closure

- Exact code head `d4ef61f10bf63b6b2159d9139e0a900a262d6d7c` passed all CI jobs in run [48487513833](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48487513833).
- Validate/build, Python learning, GPT candidate, and PostgreSQL integration all completed successfully.
- This verifies the pure signature/API evidence verifier tests only. The webhook endpoint, expected-run persistence, GitHub App token issuance, and deployment controller remain unimplemented.
