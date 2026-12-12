# GHOST AI — Implementation Status

**Last reviewed:** 2026-12-12  
**Review basis:** PR #33 feature branch, package scripts, Cloud-Mesh Worker staging workflow, provider adapters, and deployment readiness runbook.  
**Rule:** this file describes evidence, not aspiration.

## Status summary

| Area | Status | Evidence / limitation |
|---|---|---|
| TypeScript/React/Vite/Express application | DONE (baseline) | README, package.json, architecture docs |
| Scientific/epistemic domain model | DONE (baseline) | `src/types/domain.ts`, `src/features/*`, unit tests listed in package.json |
| Intent classification | DONE (baseline) | `src/lib/ai/intent-router.ts`; deterministic intent list |
| Gemini and FreeModel provider boundary | DONE (baseline) | README and `src/lib/ai/`; server-side configuration |
| Default/advanced model routing | DONE (baseline) | README describes two-tier routing and fallback |
| Independent second opinion | PARTIAL | Separate teacher review; explicitly unverified, not proof |
| Public research discovery | DONE (bounded) | OpenAlex, Crossref, Wikipedia discovery endpoint; not universal search |
| Live source retrieval | PARTIAL | Implemented, opt-in, exact-host allowlist; network integration testing still needed |
| Source snapshots and citation ID validation | PARTIAL | SHA-256/provenance workflow; does not prove semantic entailment |
| PostgreSQL source snapshot persistence | PARTIAL | Optional migration/repository; integration test is environment-gated |
| Evidence graph/adjudication/semantic verification | PARTIAL | Modules/tests exist; end-to-end research quality and benchmark validation remain |
| Research workflow orchestration | PARTIAL | Domain services and structured outputs exist; full autonomous research lifecycle not demonstrated |
| Experiment execution sandbox | NOT STARTED / NOT VERIFIED | Roadmap describes future bounded execution; no production worker evidence |
| Student-model training | PLANNED | Roadmap only; no production training pipeline verified |
| Federated learning | PLANNED / SIMULATION ONLY | Roadmap explicitly says current FedAvg is synthetic simulation; no real participants |
| User-controlled long-term memory | PLANNED | Product requirement; complete controls/integration not verified |
| Defensive cybersecurity guardrails | DONE (baseline) | Policy module, authorization-reference requirement and tests; not a cyber execution platform |
| Chat UI | DONE (baseline) | Existing React application; full feature parity/accessibility review still required |
| File/image/video/Drive ingestion | PARTIAL / NOT VERIFIED | Drive backup exists in Cloud-Mesh code; user-facing upload/ingestion flow not proven complete |
| Voice | PLANNED | No end-to-end voice implementation verified |
| Cloud-Mesh task/capability/idempotency core | DONE (foundation) | Core modules and tests |
| Cloud-Mesh Hono Worker API | DONE (staging deployment) | Dedicated `src/cloud-mesh/worker/wrangler.staging.toml`; staging Worker deploy and `/readyz` verified 2026-12-12; live provider-account E2E still pending |
| Neon Cloud-Mesh migrations 001–009 | DONE (production schema) | `docs/cloud-mesh/PRODUCTION_MIGRATION_RECORD.md`; schema only, not live Worker |
| Runtime DB grants/RLS | DONE (verified at migration time) | Migration record; owner context still needs staging E2E tests |
| GitHub OAuth/PKCE | PARTIAL (routes/UI implemented) | Owner-scoped S256 PKCE routes, refresh/disconnect, Settings controls; staging OAuth app credentials and live E2E pending |
| Google OAuth/Drive backup | PARTIAL (routes/UI implemented) | `drive.file` OAuth, callback, refresh/disconnect, owner-bound backup export and Settings controls; live OAuth E2E pending |
| Credential vault | PARTIAL | Encryption code exists; Cloudflare key binding and rotation test remain |
| GitHub App token issuer | PARTIAL | Provider code exists; app installation/key/secrets not configured |
| GitHub Actions security gate | PARTIAL | Exact SHA/webhook/API verification foundation; staging end-to-end integration pending |
| Cloudflare Pages read adapter | DONE (code) | Authenticated `cloudflare.pages.projects.list@1` capability; live provider-account verification pending |
| Neon management read adapter | DONE (code) | Authenticated `neon.projects.list@1` and `neon.branches.list@1` capabilities; live provider-account verification pending |
| GitHub read-only adapter | DONE (code) | `github.user.profile.read@1` uses only OAuth `read:user`; no repository access or writes |
| Google Drive read-only adapter | DONE (code) | `google-drive.backups.list@1` lists only owner-tagged Ghost AI backups using `drive.file`; no Drive writes |
| Provider execution engine | DONE (read-only boundary) | PostgreSQL idempotency ledger, durable audit, encrypted owner-scoped credential resolution and five read-only capabilities; provider writes not registered |
| Google Drive backup export | PARTIAL (code) | Bounded owner-bound versioned export, retention and validation-only restore; live OAuth account E2E pending |
| Restore validation | PARTIAL | Validates snapshot only; does not write/restore database records |
| Actual restore execution | NOT STARTED | Requires separately reviewed restore implementation and drills |
| Cloudflare Hyperdrive staging | BLOCKED | Staging workflow expects owner-created Hyperdrive ID; no staging Hyperdrive config verified in connected account |
| Dedicated Cloud-Mesh Worker deployment | DONE (staging only) | `ghost-ai-cloud-mesh-staging` deployed; `/readyz` previously verified ready; production untouched |
| Cloud-Mesh Pages deployment | NOT STARTED | No Ghost AI Pages project found |
| OAuth/GitHub App secrets | BLOCKED | Must be created and stored by owner in provider/Cloudflare secret dashboards |
| Staging E2E test suite | NOT COMPLETE | Requires deployed staging Worker, Hyperdrive, GitHub/Google OAuth configuration and server-side secrets |
| Production Cloud-Mesh activation | BLOCKED | Must follow staging validation and separate explicit production approval |
| GHOST OS | PLANNED / ARCHITECTURE ONLY | Separate track; no bootable image or installer |

## Verified Cloud-Mesh infrastructure facts

- Neon production project/database: Ghost-AI / `ghost_ai`.
- Production migrations 001–009 were applied and recorded.
- Pre-migration backup branch exists: `pre-cloud-mesh-migrations-2026-12-10`.
- Staging branch exists: `cloud-mesh-auth-poc`.
- Production migration verification recorded required tables, forced RLS, runtime grants, no RLS bypass, and restricted PUBLIC execution of privileged functions.
- Dedicated staging Hyperdrive is bound to the staging Worker; the readiness probe verified database connectivity, Neon Auth, origin allowlist and active vault key.
- An unrelated existing Worker was intentionally left untouched.
- Staging Worker `ghost-ai-cloud-mesh-staging` is deployed; no Cloud-Mesh Pages deployment or live provider-account operation has been performed. Production remains untouched.
- A staging deployment workflow exists at `.github/workflows/deploy-cloud-mesh-staging.yml`; source changes in `src/cloud-mesh/**` trigger a staging-only deployment. OAuth client secrets and frontend-host public URL configuration remain owner-controlled.
- Existing Render application configuration remains separate and unchanged.

## Important implementation caveats

1. A passing unit test is not a deployed integration.
2. A database migration is not proof that the application is connected to that database.
3. A provider adapter is not available to users until authenticated routes, scopes, secrets and end-to-end tests are wired.
4. Backup validation is not database restoration.
5. A model reviewer is not an independent factual verifier.
6. Source hash integrity is not proof that a source supports a claim.
7. A research roadmap is not an implemented research agent.
8. Never mark a feature DONE without file/test/infrastructure evidence and a dated review.
