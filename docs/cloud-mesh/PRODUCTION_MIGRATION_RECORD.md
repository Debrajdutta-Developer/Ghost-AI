# Cloud-Mesh Production Migration Record

**Date:** 2026-12-10  
**Project:** Neon `Ghost-AI`  
**Database:** `ghost_ai`  
**Production branch:** `main`

## Safety preparation

- Created `pre-cloud-mesh-migrations-2026-12-10` from production `main` before applying schema changes.
- Applied and checked migrations 002–009 on the isolated `cloud-mesh-auth-poc` branch first. That branch already contained migration 001.
- No existing application rows were intentionally modified by these additive schema migrations.

## Applied migrations

- 001 — Cloud-Mesh tasks, task events, idempotency records and owner RLS.
- 002 — Provider grants and encrypted credential storage.
- 003 — Durable one-time OAuth state and PKCE verifier storage.
- 004 — OAuth state binding to the exact pending provider grant.
- 005 — Provider identity metadata and refresh leases.
- 006 — Security-gate expected-run records and privileged verification functions.
- 007 — Owner-scoped execution audit events.
- 008 — Revoke PUBLIC execution on privileged OAuth/security-gate functions.
- 009 — Grant required schema/table/sequence/function access to the restricted runtime roles when present.

## Production verification

- Required Cloud-Mesh tables exist.
- Forced RLS is enabled on tasks, provider grants, encrypted credentials and execution-audit events.
- `ghost_ai_source_runtime` has the required Cloud-Mesh grants and does not have RLS-bypass privileges.
- The runtime role sees zero Cloud-Mesh rows without a transaction-local owner context.
- The four privileged OAuth/security-gate functions are not executable by PUBLIC and remain executable by the runtime role.

## Deployment status

- Cloudflare account inspection found no Hyperdrive configuration and no Ghost AI Worker or Pages project.
- An unrelated existing Worker was not changed.
- OAuth app credentials, GitHub App/webhook credentials, vault key bindings and protected production environment remain unconfigured.
- No Worker/Pages deployment or live provider operation was performed.
- Render configuration remains unchanged.

## Next blockers

1. Create a dedicated non-production Cloudflare Worker and Hyperdrive binding to the Neon test branch.
2. Configure OAuth apps and secrets through protected secret stores; never commit or paste credentials into chat.
3. Run disposable GitHub and Google OAuth end-to-end tests.
4. Wire read-only provider adapters into authenticated Worker capability routes.
5. Validate backup upload and owner-bound restore validation against the non-production Worker.
6. Keep provider writes disabled until execution, idempotency, audit and rollback/reconciliation tests pass.
