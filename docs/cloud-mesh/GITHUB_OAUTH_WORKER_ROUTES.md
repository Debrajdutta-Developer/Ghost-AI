# Provider OAuth, Vault and Google Drive Backup

**Status:** OAuth routes and Settings connection controls are implemented on PR #33's feature branch. Staging OAuth client credentials and live account round trips remain pending; production is untouched.

## GitHub OAuth routes

- `POST /api/v1/providers/github/connect` — authenticated. Creates an owner-scoped pending grant and durable S256 PKCE state, then returns the GitHub authorization URL. The only requested scope is `read:user`.
- `GET /oauth/github/callback` — public callback. Consumes state atomically before code exchange, verifies provider and exact redirect URI, requires `read:user`, resolves account identity through GitHub's fixed API origin, encrypts tokens and activates only the grant bound to the consumed state. On success it returns the browser to the configured frontend origin.
- `POST /api/v1/providers/github/:grantId/refresh` — authenticated. Acquires a database-backed refresh lease, decrypts the refresh token server-side, exchanges it and atomically stores both rotated tokens.
- `POST /api/v1/providers/github/:grantId/disconnect` — authenticated and explicitly confirmed. Calls GitHub's remote grant-revocation endpoint before local revocation and encrypted credential deletion.

## Google Drive OAuth and backup routes

- `POST /api/v1/providers/google-drive/connect` — authenticated Google OAuth initiation using S256 PKCE, offline access and explicit consent for the narrow `drive.file` scope.
- `GET /oauth/google-drive/callback` — consumes one-time state, exchanges the code, requires Drive file scope and an offline refresh token, encrypts both tokens and activates the owner-scoped grant. On success it returns the browser to the configured frontend origin.
- `POST /api/v1/providers/google-drive/:grantId/refresh` — authenticated refresh using the same database lease. Google may omit a rotated refresh token; in that case the existing encrypted refresh token is preserved.
- `POST /api/v1/providers/google-drive/:grantId/disconnect` — explicitly confirmed remote token revocation followed by local credential deletion.
- `POST /api/v1/backups/google-drive` — authenticated and explicitly confirmed. Accepts a caller-supplied JSON snapshot, rejects obvious credential-bearing field names recursively, caps the snapshot at 12 KB, and creates or updates one app-created file named `Ghost AI Cloud-Mesh Backup.json`.

**Backup limitation:** The Worker exports a bounded allowlist of Cloud-Mesh operational records (tasks, task events, security-gate runs and execution audit events), excludes provider grants, encrypted credentials, OAuth state and idempotency records, and writes versioned owner-bound files with retention. It does not export every application conversation, uploaded file, or project source tree. Restore validation is read-only; it does not restore records.

## Durable state and credential storage

- Migration 003 stores only a SHA-256 state digest and envelope-encrypted PKCE verifier. State consumption is atomic and one-time.
- Migration 004 binds OAuth state to the exact owner-scoped pending provider grant.
- Migration 005 persists provider account metadata and database-backed refresh lease fields.
- AES-256-GCM envelope encryption uses a fresh data-encryption key per credential and a Cloudflare secret keyring. Key rotation re-wraps data keys; credential plaintext is not persisted.
- Refresh completion locks the grant row, verifies lease ownership and expiry, and replaces the access/refresh pair in one transaction.
- Local revocation deletes encrypted credential rows. Browser responses never contain token values.

## Required non-production bindings

Common:
- `HYPERDRIVE` — Neon connection through Cloudflare Hyperdrive.
- `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` — existing bearer JWT verification.
- `APP_ORIGIN` — exact frontend origin allowlist.
- `CONTROL_PLANE_ORIGIN` — exact HTTPS Worker origin.
- `VAULT_ACTIVE_KEY_VERSION`, `VAULT_KEY_V1` (and future V2/V3) — padded base64 encoding exactly 32 random bytes.

GitHub OAuth:
- `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`; callback is `/oauth/github/callback`; scope is only `read:user`.

Google Drive OAuth:
- `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`; callback is `/oauth/google-drive/callback`; OAuth consent screen must allow the `drive.file` scope.

Security gate:
- GitHub App credentials and webhook secret are documented in `GITHUB_ACTIONS_SECURITY_GATE.md`.

No production secrets or OAuth connections have been provisioned. The user must create provider applications and configure Cloudflare secrets in a disposable environment before testing.

## Read-only execution capabilities

- `github.user.profile.read@1` — profile metadata only, enforced by `read:user`; repository listing/content access is not included.
- `google-drive.backups.list@1` — metadata for owner-tagged Ghost AI backup files only, enforced by `drive.file`; no arbitrary Drive browsing or writes.
- `cloudflare.pages.projects.list@1`, `neon.projects.list@1`, and `neon.branches.list@1` — existing read-only management adapters.

The Settings panel initiates GitHub and Google OAuth, validates the returned authorization host/path, supports refresh and disconnect, and reports successful callbacks after returning to the frontend.

## Remaining verification

- Owner-configured staging GitHub and Google OAuth client secrets and callback registrations.
- Disposable GitHub and Google OAuth end-to-end tests, including token expiry/refresh and disconnect/revocation.
- Authenticated owner-isolation and exact-scope tests against live staging grants.
- Cloudflare Worker runtime, Hyperdrive and Neon test-branch integration.
- Frontend host environment configuration and deployment.
- Production deployment remains disabled pending review, protected environment setup and explicit authorization.
