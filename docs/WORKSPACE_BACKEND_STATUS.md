# GHOST AI Workspace Backend Status

This document tracks the implementation state of the ChatGPT-style workspace branch. A UI destination is not treated as live unless its API, persistence, and required deployment configuration are present.

## Images
- Authenticated API: GET /api/images/status and POST /api/images/generate.
- Provider: Cloudflare Workers AI, model @cf/black-forest-labs/flux-1-schnell.
- Generated JPEGs are stored in the user's persistent Neon Library.
- Required server-only environment:
  - GHOST_IMAGE_CLOUDFLARE_ACCOUNT_ID
  - GHOST_IMAGE_CLOUDFLARE_API_TOKEN
- Provider usage may incur charges. Check current Cloudflare plan and usage before enabling.

## Persistent Library
- Authenticated API: GET/POST /api/library, GET /api/library/:id/content, DELETE /api/library/:id.
- Neon/Postgres stores metadata and bounded binary content.
- Per-file limit: 5 MB. Per-user quota: 100 files and 50 MB total.
- Accepted formats: PDF, plain text, Markdown, CSV, JSON, PNG, JPEG, WebP.
- MIME type and file signatures are checked. Ownership is enforced with forced PostgreSQL RLS.

## Scheduled Tasks
- Authenticated API: GET/POST /api/scheduled, GET /api/scheduled/:id/history, DELETE /api/scheduled/:id.
- Supports one-time, hourly, daily, and weekly schedules.
- PostgreSQL stores schedules, run history, attempts, leases, and status. Claiming uses row locks with SKIP LOCKED; failed one-time jobs retry with backoff and stop after five attempts.
- Internal dispatch endpoint: POST /internal/scheduler/dispatch. It accepts a short-lived GitHub Actions OIDC token restricted to this repository, the default-branch workflow, and schedule/manual-dispatch events. A legacy server-only bearer secret remains an optional fallback. Each call claims at most five due tasks.
- The GitHub Actions workflow `.github/workflows/scheduler-dispatch.yml` requests a short-lived OIDC token with audience `ghost-ai-scheduler` and calls the Render endpoint every five minutes. The server verifies the token signature against GitHub's published JWKS and checks the exact repository, default-branch workflow and allowed event. No shared long-lived scheduler secret is required.
- Optional legacy fallback: `GHOST_SCHEDULER_DISPATCH_SECRET` may be set server-side, but the workflow does not need or transmit it.
- The free Render service may cold-start; runs can be delayed. The trigger cadence is five minutes, not exact-to-the-second scheduling.
- Scheduled runs call the configured AI provider. Automatic source retrieval and semantic evidence verification are not yet included in scheduled runs.

## Plugins
- Curated open-source catalog is displayed in the Plugins workspace.
- Authenticated API: GET /api/plugins/catalog, GET/POST /api/plugins/drafts, GET /api/plugins/drafts/:id/scaffold, DELETE /api/plugins/drafts/:id.
- GHOST AI can produce a validated MCP manifest and a downloadable starter source bundle (package.json, TypeScript entrypoint, manifest, README).
- Generated handlers are deliberate TODO stubs and return errors. Drafts are data only; code is not executed, installed, or trusted automatically.
- Actual plugin runtime, isolated execution, per-tool permission grants, credential vault binding, installation, signature/provenance checks, and review workflow remain future work.
- MCP SDK reference: https://github.com/modelcontextprotocol/typescript-sdk
- See the curated catalog in src/lib/plugins/catalog.ts for candidates and license notes.

## Database migrations
The additive migrations are:
- 011_plugin_drafts.sql
- 012_persistent_library.sql
- 013_scheduled_tasks.sql
- 014_plugin_scaffolds.sql

These migrations (011–014) have been applied to production Neon `main` and verified. The four workspace tables have RLS enabled, forced RLS, and owner policies. The earlier temporary-branch test was isolated and did not modify production. Do not rerun migrations manually unless the migration ledger and current schema have first been checked. Never use a browser-exposed database credential.

## Release state

- Workspace changes were merged into `main` on 2026-12-15 (commit `a94471a606a63e727c5e5ad75e678f7bd2c3c796`).
- Render production deployment `dep-dcggk6fb9u1s73escgc0` is live on commit `0d7f88931d87d16e3846c5e856db652333b26447`. The production health endpoint reports `status: ok` and Neon source-snapshot storage connected.
- Production Neon Auth is enabled on `main`; email/password sign-up and OTP verification are enabled, and the Render production origin is a trusted origin.
- Production Neon `main` has migrations 011–014 applied. The four workspace tables were verified with RLS enabled, forced RLS, and their owner policies present.
- Scheduled dispatch uses a short-lived GitHub Actions OIDC token restricted to the repository's default-branch workflow. No shared scheduler secret is required. The workflow is configured for five-minute dispatch, but a successful end-to-end dispatch has not yet been observed.
- Cloudflare image generation remains disabled until the operator configures account credentials and accepts any applicable usage charges.
- The Media Platform foundation is in the codebase, but production migrations 015/016, restricted media runtime logins, object storage, model registry, and a running worker are not configured. Media generation should remain unavailable until that deployment is completed.
- Google ARTEMIS remains a documented local integration candidate; no device runtime or bridge is configured.
