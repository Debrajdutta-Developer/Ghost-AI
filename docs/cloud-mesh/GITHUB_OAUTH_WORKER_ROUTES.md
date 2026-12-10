# GitHub OAuth Worker Routes

**Status:** Implemented as an isolated, draft PR slice. Not deployed and not connected to a production OAuth application.

## Routes

- `POST /api/v1/providers/github/connect` — requires the existing authenticated Neon Auth bearer middleware. Creates an owner-scoped pending provider grant, creates a 10-minute one-time PKCE state record, and returns only the GitHub authorization URL.
- `POST /api/v1/providers/github/:grantId/refresh` — authenticated refresh route. It acquires a short database-backed lease, decrypts the current refresh token only server-side, exchanges it, encrypts both replacement tokens, then atomically persists the pair and clears the lease. Concurrent requests cannot rotate the same token.\n- `POST /api/v1/providers/github/:grantId/disconnect` — authenticated disconnect; requires explicit confirmation, verifies grant ownership/provider, calls GitHub's remote grant-revocation endpoint, then revokes the local grant and purges encrypted credentials. If remote revocation fails, the local grant remains active so the operation can be retried.\n- `GET /oauth/github/callback` — public callback. Consumes the state exactly once before exchanging the code, checks the provider and exact callback URI, exchanges the code with PKCE, resolves the GitHub account identity through the fixed GitHub API origin, encrypts tokens with the Cloudflare secret keyring, and activates only the pending grant referenced by that state.
- Token values are never returned to the browser or written to logs. Callback responses expose only account identity and non-secret grant metadata.

## Binding requirements (non-production environment first)

- `HYPERDRIVE` — Neon connection through Cloudflare Hyperdrive.
- `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` — existing authentication verification settings.
- `APP_ORIGIN` — comma-separated exact frontend origin allowlist.
- `CONTROL_PLANE_ORIGIN` — exact HTTPS origin of this Worker; callback path is fixed to `/oauth/github/callback`.
- `GITHUB_OAUTH_CLIENT_ID` — GitHub OAuth App client ID (non-secret Worker variable).
- `GITHUB_OAUTH_CLIENT_SECRET` — GitHub OAuth App secret (Cloudflare secret only).
- `VAULT_ACTIVE_KEY_VERSION`, `VAULT_KEY_V1` (and future V2/V3) — Cloudflare secret bindings. Each key must be padded base64 encoding exactly 32 random bytes.

The GitHub OAuth App callback URL must exactly match `CONTROL_PLANE_ORIGIN + /oauth/github/callback`. Requested scope is limited to `read:user`; repository access is deliberately not requested. Repository automation should later use a GitHub App with narrowly scoped installation permissions.

## State/grant binding migration

Migration `004_oauth_grant_binding.sql` adds a composite owner-scoped foreign key from OAuth state to the exact provider grant and extends the atomic consume function to return the grant ID. The callback cannot choose a grant based on a browser-supplied user or grant identifier.

The OAuth state store still encrypts the PKCE verifier before persistence and stores only a SHA-256 state digest. Concurrent callbacks cannot both consume the same state. Legacy rows without a grant ID are rejected.

## Not yet implemented

- Race-safe refresh-token locking and atomic rotated-token persistence.
- GitHub OAuth App remote token revocation and a user-facing disconnect route.
- Persisting verified external account ID/login in provider-grant metadata.
- End-to-end test using a dedicated disposable GitHub OAuth App.
- Cloudflare Worker deployment, Hyperdrive provisioning, secret provisioning, and production readiness.
- Cloudflare, Google Drive, and Neon OAuth adapters.

## Safety boundary

No production Neon migration, production secret, OAuth account connection, merge, or deployment was performed. The PR must remain draft until CI, code review, disposable-environment OAuth testing, refresh/disconnect work, and the remaining MVP acceptance criteria are complete.
