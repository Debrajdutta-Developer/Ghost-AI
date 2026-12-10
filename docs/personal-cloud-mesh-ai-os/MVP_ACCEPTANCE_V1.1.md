# MVP Acceptance Criteria — Architecture v1.1

A demo is not complete until repeatable and independently verified.

## Identity and consent
- [ ] Better Auth migrations reviewed and applied to disposable Neon branch first.
- [ ] Secure, HttpOnly, correctly configured SameSite cookies.
- [ ] CSRF and OAuth state/nonce/callback allowlist tests pass.
- [ ] Session expiry, refresh/rotation, logout, server-side revocation tested.
- [ ] Login/callback/recovery rate limits enforced.
- [ ] Neon pooling and scale-to-zero cold-start behavior tested.
- [ ] App sign-in separate from GitHub repository authorization and Drive authorization.
- [ ] Minimum scopes shown; each provider independently disconnectable.
- [ ] No raw token in browser storage, logs, database plaintext, Git, model context, or artifacts.
- [ ] Vault key external to DB; key version, rotation, and incident revocation tested.

## Planning and MCP
- [ ] Bengali/Banglish goals accepted.
- [ ] Structured plan includes assumptions, sources, requested permissions, risk, and quota needs.
- [ ] Every external write shown for approval.
- [ ] Ambiguity causes clarification rather than guessing.
- [ ] MCP capabilities versioned, schema-validated, scope-checked, and revocable.
- [ ] Model cannot invent tools or invoke arbitrary URLs/SQL/shell.

## GitHub Security Gate
- [ ] User selects authorized repository.
- [ ] Writes target a feature branch, not default branch.
- [ ] Workflow permissions least-privilege; Actions reviewed/pinned.
- [ ] Untrusted PR code never receives deployment secrets.
- [ ] No privileged pull_request_target execution of untrusted code.
- [ ] Gitleaks, Semgrep, OSV-Scanner, unit tests, and production build run.
- [ ] Playwright status explicit if included.
- [ ] Report distinguishes pass, fail, and not-run.
- [ ] Webhook signature and replay/delivery protection verified.
- [ ] GitHub API independently verifies repo, workflow, run ID, event/ref, exact SHA, conclusion, and required jobs.
- [ ] Duplicate delivery does not duplicate side effects.
- [ ] Missing, failed, stale, cancelled, or SHA-mismatched results block deploy.

## Pages deployment and rollback
- [ ] Explicit user approval required.
- [ ] Deploy token only in protected GitHub Environment secret with narrow scope.
- [ ] Exact verified SHA deployed.
- [ ] Deployment ID, URL, source SHA, and status recorded.
- [ ] Live URL and provider metadata independently checked.
- [ ] Last known-good release retained and rollback tested.
- [ ] Quota/limit errors surfaced.

## Generated /admin
- [ ] Super Admin / Editor / User permission matrix defined.
- [ ] Server-side auth and role checks on every admin API/action.
- [ ] Tenant/user ownership enforced for every data operation.
- [ ] Client role values never trusted.
- [ ] Unauthenticated, direct API, cross-user, privilege-escalation, unauthorized-write tests pass.
- [ ] Privileged actions audited.
- [ ] CSRF, schema validation, output encoding, and rate limits present.
- [ ] RLS tested with non-owner runtime role where used.

## Google Drive backup
- [ ] Minimum Drive scope and user-selected destination.
- [ ] Archive includes clean source, lockfile, manifest, source SHA, safe deployment metadata.
- [ ] Excludes .env files, tokens, API keys, private keys, credentials, local state, caches, and private runtime data.
- [ ] Checksum calculated before upload.
- [ ] File ID, size, checksum/manifest, and revision verified after upload.
- [ ] Backup status distinct from deployment status.
- [ ] Retry idempotent; Drive disconnect/revoke works.

## Idempotency, quotas, audit, recovery
- [ ] Durable task ID and scoped idempotency key for every external write.
- [ ] Duplicate tasks/webhooks do not duplicate commits, deployments, or backups.
- [ ] Ambiguous timeout queries provider state before retry.
- [ ] Known, estimated, and unknown quota distinguished.
- [ ] Retry-After and bounded backoff respected.
- [ ] Fallback requires equivalent capability, valid grant, and consent for data movement.
- [ ] Partial task resumes without repeating completed side effects.
- [ ] Audit records actor, goal, plan, permissions, provider, timestamps, and outcome.
- [ ] Logs redact tokens and sensitive payloads.
- [ ] User can export task history and disconnect providers.

## End-to-end release gate
- [ ] Full workflow succeeds twice from fresh test projects/accounts.
- [ ] Each run ties task ID to exact repo commit, passing gate, Pages deployment, and checksum-verified Drive backup.
- [ ] No success claim without external-state verification.

**PASS:** all required criteria satisfied.  
**BLOCKED:** any critical identity, authorization, security, commit-verification, deployment, or backup-integrity failure.  
**PARTIAL:** non-critical capability unavailable and clearly disclosed; this is not full MVP acceptance.
