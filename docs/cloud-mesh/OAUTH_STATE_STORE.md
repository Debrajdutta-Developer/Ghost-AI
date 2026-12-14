# Cloud-Mesh OAuth State Store

## Status
Implemented as an isolated code slice in PR #14. It is not wired into a live OAuth callback or deployed Worker.

## Security and data flow
1. OAuth initiation generates a 256-bit random state token; only its SHA-256 base64url digest is persisted.
2. The PKCE code verifier is envelope-encrypted with `EncryptedCredentialVault` before it reaches PostgreSQL. The encryption context binds it to user ID, provider ID, and state digest.
3. The record is written under a transaction-local `cloud_mesh.user_id` identity and protected by row-level security.
4. The unauthenticated callback supplies the opaque state digest to `cloud_mesh.consume_oauth_state`.
5. The database function performs one atomic `DELETE ... RETURNING` for an unexpired digest. Concurrent callbacks cannot both obtain a record.
6. The adapter decrypts the verifier only after successful consumption. If decryption fails, the state remains consumed; retry is intentionally denied.
7. Expired matching rows are deleted without returning credentials.

## Important implementation boundaries
- Migration: `src/cloud-mesh/db/migrations/003_oauth_state_store.sql`.
- Adapter: `src/cloud-mesh/db/postgres-oauth-state-store.ts`.
- Integration test: `src/cloud-mesh/db/postgres-oauth-state-store.integration.test.ts`.
- Migration runner includes migration 003.
- The SQL consume function is SECURITY DEFINER with a fixed search path. Its table is RLS-enabled but not FORCE-RLS so the function owner can bypass row policy for the narrowly scoped atomic consume. Runtime inserts remain subject to RLS. The state digest has 256 bits of entropy; the function accepts only the fixed 43-character base64url digest and deletes at most that exact row.
- The consume function returns only encrypted verifier material and metadata. Plaintext verifier is decrypted in the application only after the one-time delete.
- Do not use the in-memory adapter in production.

## Not yet implemented
- Wire the Postgres store into the Worker OAuth initiation/callback routes.
- Implement provider-specific authorization-code token exchange.
- Validate provider callback error handling, issuer/redirect binding, and returned identity.
- Persist encrypted access/refresh tokens into provider grants.
- Implement refresh rotation, provider-side revocation, and race-safe refresh locking.
- Configure Hyperdrive and keyring secrets in a non-production test environment.
- Run end-to-end OAuth tests against provider test apps.

## Deployment boundary
No production migration, Neon `main` mutation, OAuth provider secret, Cloudflare secret, or deployment was performed. The migration is registered in the test migration runner only; apply it only to an approved disposable/test database.