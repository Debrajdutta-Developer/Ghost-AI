# Media Platform Deployment Runbook

Status: deployment is NOT yet performed. This runbook records the verified account state and the safe rollout sequence for PR #50.

## Verified account state (2026-12-15)

### GitHub
- Repository: `Debrajdutta-Developer/Ghost-AI`
- Feature branch: `feature/local-free-media-engines`
- Draft PR: #50
- The live feature head is tracked by PR #50; this runbook avoids pinning a commit SHA that changes when the runbook itself is updated.
- Earlier CI run #1459 (`49454757730`) passed before the migration-sequence correction. No workflow run is visible for the current feature head yet; do not treat the current head as CI-verified.

### Render
- Existing app service: `ghost-ai`
- Service ID: `srv-dcbmhfjm8hqs73far44g`
- URL: `https://ghost-ai-omkf.onrender.com`
- Current deployment branch: `main`
- Current plan: `free`
- Build: `npm install && npm run build`
- Start: `npx tsx server.ts`
- Latest Render inventory contains 21 services, down from 25 in the previous audit. Four previously listed services are no longer present; their deletion status is not independently confirmed. This leaves four apparent slots under the previously observed 25-service workspace cap. It includes two Cloud-Mesh staging UI static sites, but no dedicated media staging API or persistent media background-worker service.
- The current service environment key list does not include the media database, dispatcher, worker registry, model registry or S3/R2 settings.
- Do not change this production service to the feature branch until staging validation is complete.

### Neon
- Project: `Ghost-AI`
- Project ID: `lively-night-98953647`
- PostgreSQL: 18
- Primary branch: `main` (`br-misty-silence-biu741t3`)
- Existing `cloud-mesh-staging` branch: `br-raspy-unit-biih5dl5`
- The existing `cloud-mesh-staging` branch remains separate from the dedicated `media-platform-staging` branch.
- The original media SQL was initially applied as 013/014 only to `media-platform-staging`. Canonical migrations 015/016 were re-applied successfully on 2026-12-15 in one transaction. Both media tables, forced RLS policies, API/worker table grants, and worker claim-function execution were verified on staging. Production Neon `main` remains untouched.

## Deployment topology

Use separate resources and credentials for:
1. Web/API service (authenticated user requests; API database role only).
2. Dispatcher/background worker service (worker database role only).
3. Private R2 bucket for media bytes.
4. Neon PostgreSQL for durable jobs and Library metadata.

Never place database URLs, R2 credentials, worker bearer tokens, provider tokens or model registry secrets in browser variables, notebooks, GitHub source files or client-side bundles.

## Required secrets and configuration

### API service
- `GHOST_MEDIA_API_DATABASE_URL`: dedicated login in `ghost_media_api_runtime`.
- `GHOST_MEDIA_MODELS_JSON`: only reviewed, enabled model entries.
- `GHOST_MEDIA_S3_ENDPOINT`
- `GHOST_MEDIA_S3_BUCKET`
- `GHOST_MEDIA_S3_ACCESS_KEY_ID`
- `GHOST_MEDIA_S3_SECRET_ACCESS_KEY`

### Dispatcher / worker service
- `GHOST_MEDIA_DISPATCHER_DATABASE_URL`: dedicated login in `ghost_media_worker_runtime`.
- `GHOST_MEDIA_WORKERS_JSON`: server-side worker registrations and random bearer tokens.
- Cloudflare image pilot credentials and model ID only if that provider adapter is selected.

### Migration-only environment
- `GHOST_MEDIA_MIGRATION_DATABASE_URL`: elevated migration identity. Use only for the manual migration command; never configure it on the API or worker service.

## Safe rollout sequence

1. Create or explicitly select a dedicated Neon staging branch for Media Platform. Do not assume the existing Cloud-Mesh staging branch is the correct target.
2. Provision the two NOLOGIN group roles as a database administrator:
   - `ghost_media_api_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS`
   - `ghost_media_worker_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS`
3. Create separate least-privilege login roles as members of the matching group roles. Keep migration, API and dispatcher identities separate.
4. Apply media migrations 015 and 016 to staging only, using the migration-only identity.
5. Create a private R2 bucket and configure lifecycle deletion for the `media/temporary/` prefix after 24 hours.
6. Deploy the API feature branch to a separate staging web service; do not repoint the existing production `ghost-ai` service.
7. Deploy `npm run worker:media:image` as a separate persistent background worker. Do not start it inside the web process.
8. Keep the model registry disabled until the exact checkpoint, weights, VAE, encoders, adapters and dependencies have been reviewed for the intended commercial use. The sample model entry in `.env.example` is deliberately disabled and not commercially approved.
9. Run authenticated end-to-end tests: submit, poll, cancel, retry, upload, Library save/download, cross-user denial and temporary-object expiry.
10. Only after staging acceptance, plan a production migration with a fresh backup and a rollback procedure.

## Current blockers

- No dedicated Render media worker service exists yet. The latest 21-service inventory leaves apparent room for separate staging services, subject to Render confirming capacity.
- Media-specific environment variables are not configured on the existing `ghost-ai` service.
- A dedicated `media-platform-staging` Neon branch has been created; see the staging execution record below.
- No R2 bucket or lifecycle policy has been verified.
- No commercial-use model has been approved/enabled.
- Music and Video provider adapters and persistent workers remain incomplete; this rollout only targets the image pilot.

## Explicit non-goals

- Do not merge PR #50 as part of staging setup.
- Do not run migrations against Neon `main`.
- Do not reuse the Cloud-Mesh staging branch without confirmation.
- Do not claim unlimited compute or zero-cost production inference.
- Do not enable Music/Video generation before model licensing, benchmarks and workers are complete.


## Staging execution record (2026-12-14)

- Created Neon branch `media-platform-staging` from `main`: `br-lively-sky-biv4ne6w`.
- Confirmed its database is `ghost_ai` (not the default `neondb`).
- Initial SQL was applied as migrations 013 and 014 to this staging branch. On 2026-12-15, canonical migrations 015 and 016 were re-applied successfully in one transaction.
- Verified `ghost_media_jobs` and `ghost_media_library_items` exist.
- Provisioned non-login, non-superuser, non-BYPASSRLS group roles:
  - `ghost_media_api_runtime`
  - `ghost_media_worker_runtime`
- Provisioned separate login roles:
  - `ghost_media_api_login`
  - `ghost_media_worker_login`
- Granted each login role membership in its matching runtime group. Revoked broad direct table and sequence privileges inherited from Neon read-only role provisioning; intended access is through the matching runtime group grants.
- The production Neon `main` branch remains untouched.

### Deployment capacity blocker

- Render service creation was attempted for a separate staging API service, but the workspace rejected it: Hobby Tier is limited to 25 services and the workspace is already at that limit.
- No existing production service was modified to work around this limit.
- The staging API and persistent worker therefore remain undeployed. Do not repurpose unrelated services.
- A Render plan/service-capacity change or an explicitly approved cleanup of unused services is required before creating separate staging services. The latest live inventory still shows 25 services, including `ghost-ai-cloud-mesh-ui-staging` and `ghost-ai-cloud-mesh-staging-ui`; neither is the media API or worker.
- The staging Neon Auth integration is available. Its trusted origins currently include the production origin only; add the new staging origin after the staging API URL exists.
- No Cloudflare R2 bucket, credentials, or lifecycle rule has been provisioned or verified.
- The model registry remains disabled; no commercial-use model has been approved.


### Cloudflare R2 activation check

- Cloudflare account identity is connected, but the R2 bucket-list API returned HTTP 403 with Cloudflare error 10042: R2 must first be enabled in the Cloudflare Dashboard.
- No R2 bucket was created and no subscription/billing change was attempted.

## Latest verification (2026-12-15)

- Render service inventory was re-read: 21 services are present. Four services from the previous 25-service inventory are no longer listed: `gcp-bridge-api`, `cloud-gaming-backend`, `workshop-frontend`, and `workshop-backend`. Two Cloud-Mesh staging UI static sites remain; no separate media API or background worker exists. The prior 25-service capacity blocker appears cleared, with four apparent slots available.
- Earlier CI run #1459 (`49454757730`) passed before the final migration-sequence documentation updates. Check the live PR #50 head and its GitHub Actions checks for current validation; do not treat earlier runs as validation of later commits.
- No production service, production database, R2 billing setting, or model enablement was changed during this verification.
- Enable R2 in the Cloudflare Dashboard only after reviewing the account's current billing/usage terms. Then create the private staging bucket, generate bucket-scoped S3 credentials, and configure the 24-hour temporary-prefix lifecycle rule.


### Migration sequence correction (2026-12-15)

- The workspace branch already uses `013_scheduled_tasks.sql` and `014_plugin_scaffolds.sql`. Media migrations were therefore renumbered to `015_media_jobs.sql` and `016_media_worker_dispatcher.sql` to keep migration identifiers unique.
- `scripts/migrate-media-jobs.ts` now applies 015/016. Both canonical files were re-applied to `media-platform-staging` on 2026-12-15 as 31 statements in one transaction; the migration completed successfully.
- No production database or service was changed.
- The migration-sequence correction and staging verification are documented above. Check the live PR #50 head and its GitHub Actions checks for the current CI status; earlier passing runs do not validate a later commit.
- Post-migration verification confirmed `ghost_media_jobs` and `ghost_media_library_items` both have RLS enabled and forced, and owner policies are present.
- Verified the API login can access the jobs table, the worker login can access the jobs table, and the worker login can execute `ghost_media_claim_next`. The API/worker runtime roles remain NOLOGIN, NOSUPERUSER and NOBYPASSRLS.
- No Render service was deployed, no R2 bucket was created, and no production configuration was changed.
