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

After the PR is merged and before the updated app is deployed, apply them against production Neon using the server-side GHOST_SOURCE_SNAPSHOT_DATABASE_URL:
```bash
npm run db:migrate:workspace
```
Do not use a browser-exposed database credential. The migrations were tested together on a temporary Neon branch; production was not changed by that test.

## Release state
- Changes are on feature/chatgpt-style-workspace and included in PR #49.
- Do not consider production updated until the PR is merged, migrations are applied, optional Cloudflare image credentials are configured if image generation is enabled, and Render deploy/health checks pass.
