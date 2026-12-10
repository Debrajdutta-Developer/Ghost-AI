# Provider Grants and Encrypted Credential Vault

**Status:** Encrypted credential vault, Cloudflare secret keyring adapter, owner-scoped grant/credential repository, GitHub and Google OAuth Worker flows, and provider refresh/revocation paths are implemented in the draft PR chain. Production secrets and disposable OAuth end-to-end validation remain outstanding.

## Trust boundaries

- A provider grant belongs to exactly one authenticated user and one provider.
- A grant is not usable until its status is `active`, its expiry is in the future, and the required scopes are present.
- Revocation must disable the grant before deleting or rotating stored credentials.
- Provider credentials are never returned to browser clients, task results, logs, audit metadata, or AI prompts.
- The Worker must decrypt only immediately before a provider API call and must not persist plaintext.
- The Cloud-Mesh control plane must never accept a credential value from an untrusted task payload.

## Envelope encryption

`src/cloud-mesh/security/credential-vault.ts` uses a fresh random 256-bit data-encryption key for each credential. AES-256-GCM encrypts the credential. A separate versioned platform-managed AES-256-GCM key wraps the data key. Associated data binds both encryption layers to the user ID, provider ID, and grant ID, preventing ciphertext substitution between accounts or providers.

Only ciphertext, nonces, wrapped data key, algorithm, and key version are stored. The wrapping key must be supplied by a server-side secret/KMS binding and must never be committed to source control. Use non-extractable CryptoKey objects where the platform permits. Key rotation re-wraps credentials under the new active key version; retain old key versions until all records are rotated and verified.

The implementation intentionally exposes a keyring interface rather than reading environment variables directly. A platform adapter must validate and import exactly 32 bytes from a secret manager, enforce a configured active version, and fail closed when a key is absent.

## Database

Migration `002_provider_grants_vault.sql` adds owner-scoped provider grants and encrypted credential envelopes. Both tables use forced RLS and the same transaction-local `cloud_mesh.user_id` boundary as task data.

Apply only to an isolated disposable database branch after reviewing the migration. Do not apply to production until a migration release has been explicitly approved.

## Remaining work

1. Add a keyring adapter backed by Cloudflare secret bindings or a managed KMS; no key material belongs in GitHub.
2. Add transactional grant and credential repositories using the existing per-user RLS transaction helper.
3. Add provider-specific OAuth authorization-code + PKCE flows, state/nonce validation, exact redirect URI allowlists, token expiry, refresh rotation, and revocation.
4. Add grant-scope authorization checks to every capability execution.
5. Add audit events that contain grant IDs and outcome codes only, never token values.
6. Add provider API adapters with bounded timeouts, response-size limits, retry budgets, and idempotency.
7. Add tests for revocation races, refresh-token rotation, key rollover, and database ownership isolation.

No OAuth credentials, production secrets, provider API calls, or production deployment are included in this increment.
