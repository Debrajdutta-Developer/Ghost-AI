# Architecture Decisions — v1.1 Additions

These decisions extend the original ADR list. Do not silently weaken them.

## ADR-011 — Webhook is notification; provider API is authority
**Status:** Accepted. Verify webhook signature/replay/delivery ID, then independently fetch workflow and jobs from GitHub API. Bind result to repository, workflow, run ID, event, ref, exact SHA, conclusion, and required jobs.

## ADR-012 — Better Auth lifecycle must be tested, not merely connected
**Status:** Accepted. Better Auth + Neon requires reviewed migrations, secure cookies, CSRF, OAuth state/callback validation, session expiry/revocation, rate limits, pooling, backup/restore, and secret rotation. Disposable-branch tests precede production.

## ADR-013 — Protected deployment secret boundary
**Status:** Accepted. Cloudflare token is stored only as a narrowly scoped GitHub Actions secret in a protected Environment, available only after successful checks and explicit approval. Cloudflare Git integration from a protected branch is an alternative after verified promotion.

## ADR-014 — Idempotent external side effects
**Status:** Accepted. Every task and external write has durable task ID and scoped idempotency key. Persist webhook delivery IDs. Query provider state before retrying ambiguous writes.

## ADR-015 — Quota-aware scheduling and consent-preserving fallback
**Status:** Accepted. Track known/estimated/unknown quotas, retry-after, cold starts, and provider status. Fallback only to an authorized provider with equivalent capability and explicit consent for data movement.

## ADR-016 — Verified-release rollback
**Status:** Accepted. Store last known-good deployment ID and tested commit SHA. Roll back by redeploying a previously verified release; database rollback is a separate migration/backup concern.

## ADR-017 — Admin UI is not an authorization boundary
**Status:** Accepted. Generated /admin enforces deny-by-default role and ownership checks on server APIs/actions, with direct authorization tests and audit logs. Client route guards are UX only.

## ADR-018 — Drive backup is integrity-checked and secret-free
**Status:** Accepted. Archive clean source, lockfile, manifest, commit SHA, and safe deployment metadata. Exclude secrets/private runtime data. Verify uploaded file ID, size, checksum, and revision.
