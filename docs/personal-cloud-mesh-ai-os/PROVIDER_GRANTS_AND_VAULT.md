# Provider Grants and Credential Vault

**Status:** Encryption primitives and isolated database migration authored; OAuth integration is not enabled.

## Encryption
- AES-256-GCM via Web Crypto, with a fresh 96-bit nonce and 128-bit authentication tag.
- Authenticated data binds each ciphertext to the vault purpose, schema version, user, provider and credential ID.
- Key material is imported as a non-extractable CryptoKey and never stored in PostgreSQL.
- Rotation decrypts with the old key and re-encrypts with a new key ID and fresh nonce.
- Runtime keys must come from a server-side secret manager, never Vite variables, browser bundles, GitHub files, logs or client storage.

## Provider grants
Grants record owner, provider, minimal scopes, expiry and status. Malformed/wildcard scopes and expired grants are rejected. Revoked or expired grants must not authorize operations.

## Database
Migration 002 creates owner-scoped grants and ciphertext-only credential rows with forced RLS. It has not been applied to Neon production or the disposable test branch.

## Remaining integration
- OAuth start/callback with state, PKCE where supported, exact redirect URI and CSRF checks.
- Server-side token exchange and provider identity verification.
- Encrypted access/refresh token persistence after explicit consent.
- Refresh-token rotation and revocation.
- Secret-manager binding, key rotation rollout and audit events.
- Transactional repository using Hyperdrive and request-scoped RLS identity.
- Provider-specific least-privilege scope maps and disconnect UI.

No provider connection or external API execution is enabled by this increment.
