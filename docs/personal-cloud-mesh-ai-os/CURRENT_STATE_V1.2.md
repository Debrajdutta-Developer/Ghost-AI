# Current State — 2026-12-10

## Current development chain
- PR #12: authenticated Cloud-Mesh Workers control plane and GitHub Actions evidence verifier.
- PR #13: provider grants and encrypted credential vault foundation; stacked on PR #12.
- Both are Draft/Open and unmerged.

## Latest PR #13 revision
- Branch: feature/cloud-mesh-provider-vault
- Commit: de113d5e6a9b710f7af029d4a0d21b4a7beb5a24
- CI run: 48491638519 (queued at last check).
- Previous CI runs were still in progress; they do not prove the latest commit passed.

## Security boundaries
- Vault code contains no production key.
- OAuth callbacks and provider execution are not enabled.
- Migration 002 is authored but not applied to Neon.
- Neon production main and the disposable auth POC branch were not changed by this increment.
- No Cloudflare Worker or Pages deployment was made.
- No GitHub PR was merged.

## Next engineering sequence
1. Wait for and inspect CI on the exact PR #13 head.
2. Implement a transactional provider-grant/credential repository with per-request RLS identity.
3. Add OAuth state/PKCE/CSRF and callback validation, starting with one provider and least-privilege scopes.
4. Add server-side secret-manager binding and documented key rotation/recovery.
5. Persist expected GitHub Actions runs before dispatch; add webhook endpoint and independent API verification.
6. Add GitHub App token issuance and user-authorized workflow dispatch.
7. Add exact-tested-SHA Pages deployment with approval, idempotency and rollback.
8. Add Google Drive backup that excludes credentials and secrets.
9. Run end-to-end tests on disposable resources before any production authorization.

Do not merge, deploy, or apply Neon migrations without explicit user authorization.
