# GHOST AI Workspace Backend Status

This document tracks the real implementation state of the ChatGPT-style workspace branch. A UI destination is not treated as a live capability unless its API and persistence are connected.

## Implemented in this branch

### Images
- Authenticated API: GET /api/images/status and POST /api/images/generate.
- Provider: Cloudflare Workers AI, model @cf/black-forest-labs/flux-1-schnell.
- Generated JPEGs are saved to the user's Neon Library.
- Server-side environment required:
  - GHOST_IMAGE_CLOUDFLARE_ACCOUNT_ID
  - GHOST_IMAGE_CLOUDFLARE_API_TOKEN
- The API token must have Workers AI permissions. Provider usage may incur charges; check Cloudflare's current plan and usage before enabling.
- No secret is exposed to browser code.

### Persistent Library
- Authenticated API: GET/POST /api/library, GET /api/library/:id/content, DELETE /api/library/:id.
- Neon/Postgres stores file metadata and bounded binary content.
- Per-file limit: 5 MB. Per-user quota: 100 files and 50 MB total.
- Accepted formats: PDF, plain text, Markdown, CSV, JSON, PNG, JPEG, WebP.
- MIME type and file signatures are checked. Ownership is enforced with forced PostgreSQL RLS.

### Plugins
- Curated open-source catalog is displayed in the Plugins workspace.
- Authenticated API: GET /api/plugins/catalog, GET/POST /api/plugins/drafts, DELETE /api/plugins/drafts/:id.
- GHOST AI can design a plugin manifest in chat; the user can validate and save the manifest as a Neon-backed draft.
- Drafts are data only. Plugin code is not executed, installed, or trusted automatically.
- MCP runtime, isolated execution, permission grants, credential vault binding, installation, and signature/provenance checks remain future work.
- See [PLUGIN_CATALOG.md](./PLUGIN_CATALOG.md) for candidate projects, licenses, and review notes.

## Database migrations

Two additive migrations are included:
- 011_plugin_drafts.sql
- 012_persistent_library.sql

After this branch is merged and before the updated app is deployed, apply them against the production Neon database using the configured server-side GHOST_SOURCE_SNAPSHOT_DATABASE_URL:

```bash
npm run db:migrate:workspace
```

Do not run the migration scripts with a browser-exposed or client-side database credential. Both tables use owner-scoped forced RLS.

## Not yet implemented

### Scheduled tasks
The current Scheduled page is still a placeholder. No schedule is being created or executed yet. A reliable scheduler needs a durable queue plus an external trigger/worker. The Render web service is on the free plan and may sleep, so an in-process timer would silently miss tasks. The scheduler design must account for retries, leases, idempotency, time zones, run history, cancellation, and a continuously available trigger.

### Plugin execution
The plugin draft API is not an execution runtime. Do not enable arbitrary JavaScript or shell execution inside the Express process. The next stage needs a separately isolated MCP worker with explicit tool scopes, per-user approvals, outbound-host allowlists, quotas, timeouts, and audit logs.

## Release state
- Changes are on feature/chatgpt-style-workspace and included in PR #49.
- Do not consider production updated until the PR is merged, database migrations are applied, required Cloudflare environment variables are configured, and Render deploy/health checks pass.
