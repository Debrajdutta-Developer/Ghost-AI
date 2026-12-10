# GitHub OAuth Provider Adapter

## Status
A server-side GitHub OAuth adapter is implemented in PR #14. It is a provider-specific exchange/identity primitive, not yet wired into the Cloudflare Worker callback route.

## Implemented
- Authorization-code exchange at GitHub's fixed token endpoint.
- S256 PKCE verifier submission.
- HTTPS-only redirect URI validation.
- Form-urlencoded token request and JSON response parsing.
- Access-token and refresh-token expiry parsing.
- Strict bearer token and scope validation.
- GitHub account identity lookup through the fixed `api.github.com/user` endpoint.
- Refresh-token rotation support. The adapter fails closed if GitHub does not return the replacement refresh token.
- Unit tests cover request shape, PKCE, unsafe redirect rejection, provider errors, token response validation, identity verification and refresh rotation.

## Security boundaries
- The adapter must run server-side only.
- Client ID and client secret must come from Cloudflare secret bindings, never browser input or source control.
- Token values must never be returned to browser clients, logged, included in audit metadata, or sent to the AI model.
- The caller must consume the durable OAuth state exactly once before exchange, verify the provider ID and stored redirect URI, and activate only the matching pending grant.
- Persist access and refresh tokens only through `EncryptedCredentialVault` and `PostgresProviderGrantRepository`.
- During refresh, persist the new access token and rotated refresh token atomically before discarding the old token. Concurrent refresh attempts require a database lock/lease; that orchestration is not yet implemented.

## Not yet implemented
- Worker OAuth start and callback routes.
- OAuth app configuration/secret provisioning in a disposable Cloudflare environment.
- Atomic provider grant activation after identity verification.
- Refresh locking and token persistence orchestration.
- Provider-side revocation endpoint and user-facing disconnect route.
- End-to-end tests against a dedicated GitHub OAuth test application.

## Sources
- GitHub supports S256 PKCE for OAuth and GitHub Apps; token exchange must include the original `code_verifier`.
- GitHub's expiring-token flow rotates refresh tokens; a successful refresh returns a replacement refresh token.
