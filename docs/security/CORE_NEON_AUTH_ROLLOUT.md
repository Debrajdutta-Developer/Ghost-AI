# Core Neon Auth rollout

The core Express API supports verified Neon Auth sessions through the `X-Ghost-Session` request header.

## Required deployment configuration

Configure these values on the Ghost AI API service (Render):

- `GHOST_AUTH_REQUIRED=true`
- `GHOST_AUTH_ISSUER=https://<Neon-Auth-host>` (the issuer origin; no path)
- `GHOST_AUTH_JWKS_URL=https://<Neon-Auth-host>/<auth-path>/.well-known/jwks.json` (use the exact JWKS endpoint for the same Neon Auth project/branch)

Configure this public, non-secret value on the frontend service:

- `VITE_NEON_AUTH_URL=<the Neon Auth URL for the same project/branch>`

The frontend and API must target the same Neon Auth project/branch. Add the deployed frontend origin to Neon Auth trusted domains. Do not place secrets in any `VITE_*` variable.

## Rollout sequence

1. Confirm the Neon Auth URL and JWKS endpoint for the production branch.
2. Configure the API and frontend variables above together.
3. Deploy the API and frontend from the reviewed commit.
4. Verify account creation, email verification, sign-in, sign-out, and expired-token rejection.
5. Confirm unauthenticated requests to `/api/ai/*`, `/api/live/*`, and `/api/search/*` return HTTP 401.
6. Only after this is enabled should authenticated conversation persistence be implemented.

`GHOST_AUTH_REQUIRED` defaults to false for backward-compatible staged rollout. Until it is set to true on the API, the API does not enforce this middleware. This PR does not change production environment variables or deploy anything.
