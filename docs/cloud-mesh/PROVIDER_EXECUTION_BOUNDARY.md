# Cloud-Mesh Provider Execution Boundary

**Status:** Shared execution boundary is wired to authenticated, read-only GitHub profile, Cloudflare Pages, Google Drive backup inventory, and Neon Management capabilities in the Worker API. Provider writes remain disabled.

## Execution sequence

1. Bind the authenticated owner, provider, capability, idempotency key and request hash.
2. Validate the capability input.
3. Confirm the owner's provider grant, expiry, exact required scopes and any required human approval.
4. Atomically claim the idempotency key. A different request hash is a conflict; an in-progress or failed claim is not executed again; a completed claim replays its stored result.
5. Persist a minimal `started` audit event before contacting the provider.
6. Execute through the adapter, then independently verify the result.
7. Persist a minimal success/failure audit event and complete the idempotency record.

## Safety properties

- The runner never accepts or returns credentials. Adapters must retrieve credentials server-side from the encrypted vault.
- Write operations always require explicit approval, regardless of the capability's configured risk tier.
- Adapter/provider mismatch, missing scope, expired grant, invalid input and identity mismatch fail before provider execution.
- Audit records contain owner, provider, capability, idempotency key, phase and outcome code only. Never place tokens, request bodies, response bodies or AI prompts in audit metadata.
- Adapter implementations must use provider-native idempotency where available, bounded timeouts, response-size limits and sanitized errors.
- A completed operation is replayed from the ledger. An in-progress operation is not automatically retried.
- If the provider action succeeds but final audit/ledger persistence fails, the result remains pending and the idempotency claim stays locked for reconciliation. This deliberately prefers manual reconciliation over a duplicate provider write.

## Interfaces

- `ProviderExecutionAdapter.execute` performs one provider operation.
- `ProviderExecutionAdapter.verify` independently checks the postcondition.
- `ProviderExecutionAudit.record` persists the minimal audit event. `PostgresProviderExecutionAudit` is the durable RLS-scoped implementation.
- `IdempotencyLedger` must be a transactional durable implementation in production. The in-memory ledger is test/development only.

## Worker API

`POST /api/v1/providers/execute` is authenticated and accepts a capability ID/version, JSON payload, and an `Idempotency-Key` header. The initial registry exposes only:

- `github.user.profile.read@1` — uses only the OAuth `read:user` grant; it does not list or modify repositories.
- `cloudflare.pages.projects.list@1`
- `google-drive.backups.list@1` — lists only app-created backup files tagged to the authenticated owner, under `drive.file`.
- `neon.projects.list@1`
- `neon.branches.list@1`

The route resolves only the authenticated owner's active provider grant, decrypts its access token inside the Worker using the versioned vault keyring, then invokes the shared runner with the PostgreSQL idempotency ledger and durable audit sink. Provider adapters are read-only and return sanitized metadata. Provider writes are not registered and cannot be invoked through this route.

Readiness now requires the Hyperdrive database probe, Neon Auth configuration, origin allowlist, and an active vault key version whose corresponding secret binding is present. `/readyz` remains blocked until all these dependencies are configured.

## Not yet complete

- Provider quota observation and explicit cross-provider data-transfer consent are not wired into Worker execution.
- Durable reconciliation and provider-native idempotency are still pending; the current route therefore exposes read-only operations only.
- GitHub and Google Drive capabilities enforce the exact OAuth scopes (`read:user` and `https://www.googleapis.com/auth/drive.file`). Cloudflare and Neon API-token grants still rely on the provider token's own permissions; keep those tokens least-privileged and do not assume the application read-only registry narrows the original token.
- No live provider operation or production database change has been performed.

## Tests

`src/cloud-mesh/core/provider-execution.test.ts` covers authorization-before-execution, scope checks, write approval, verification failure, completed replay, and protection against duplicate execution after persistence failure.


## Durable audit implementation

Migration `007_execution_audit_events.sql` adds an owner-scoped, RLS-enforced audit table. The repository records only owner, provider, capability, idempotency key, phase, outcome code and timestamp. It deliberately excludes payloads, prompts, provider responses and credentials. The CI PostgreSQL integration test verifies inserts and cross-owner invisibility.


## Connecting Cloudflare and Neon

The Worker exposes owner-authenticated connection endpoints for providers that use API
tokens rather than the OAuth authorization-code flow used by GitHub and Google Drive:

- `POST /api/v1/providers/cloudflare/connect` accepts `accountId` and `apiToken`.
  It validates the token by listing at most one Pages project for that account.
  Use a Cloudflare token limited to **Cloudflare Pages: Read** for the selected account.
- `POST /api/v1/providers/neon/connect` accepts `apiKey` and optional `orgId`.
  It validates the key by listing at most one project. A personal Neon key may require
  `orgId`; a project-scoped key is preferable when it supports the intended read APIs.

Both endpoints require a valid Neon Auth bearer session. The supplied credential is
sent only to the Worker over HTTPS, verified with a bounded read-only request, encrypted
with the active versioned vault key, and stored against the authenticated owner. The
credential is never returned by the API. If persistence fails, the pending grant is
revoked. Do not place API tokens in source code, browser storage, query strings, logs,
or support messages.

These endpoints establish credential onboarding; they do not grant permission for
provider writes. The execution registry remains read-only.


## GitHub and Google Drive execution scope

The GitHub capability reads only the connected account's profile through `GET https://api.github.com/user`. The OAuth grant is `read:user`; repository inventory, source contents, Actions, and all GitHub writes are deliberately outside this capability.

The Google Drive capability lists only app-created backup files whose private `appProperties` include both the Ghost AI backup marker and a SHA-256 owner binding. It uses the existing `drive.file` consent and returns metadata only; it does not download arbitrary Drive files, upload, update, or delete files.

The Settings panel starts the two OAuth flows, validates the provider authorization URL before navigating, refreshes expiring grants, and supports explicit disconnect. Successful callbacks return to the configured frontend origin. OAuth client secrets remain Worker-only.

These are code-level capabilities. Live OAuth round trips still require the owner to configure GitHub and Google OAuth client secrets, callback URLs, Google consent-screen test users/scopes, and staging vault secrets. No live account has been connected as part of this code change.
