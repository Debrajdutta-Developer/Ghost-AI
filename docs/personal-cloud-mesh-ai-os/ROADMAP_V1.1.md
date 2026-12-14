# 30-Day MVP Roadmap — Architecture v1.1

## Product proof
One repeatable flow: Bengali/Banglish goal → research/plan → explicit approval → GitHub branch → GitHub Actions security gate → independently verified Cloudflare Pages deployment → checksum-verified Google Drive backup → evidence report.

A 30-day solo-builder target is not a guarantee of OAuth approval or provider availability. Never fake a provider result; document blockers and use clearly labelled test fixtures only.

## Days 1–4 — Identity and isolated foundation
- Review v1.1 architecture and preserve GHOST AI research boundaries.
- Decide separate Neon project vs dedicated schema using disposable branch tests.
- Add domain types, Zod schemas, task state machine, audit contract.
- Build Better Auth + Neon proof of concept on disposable Neon branch.
- Verify migrations, cookies, CSRF, OAuth state/callback allowlist, session expiry/revocation, rate limits, connection pooling, and cold-start behavior.
- Separate application sign-in from GitHub/Drive resource authorization.
**Evidence:** disposable-environment identity tests pass; no production auth cutover.

## Days 5–8 — Provider authorization and vault
- Register GitHub/Google OAuth clients or GitHub App with minimum scopes.
- Implement provider consent, status, disconnect, and revocation lifecycle.
- Design token encryption using vetted authenticated encryption, external key storage, AAD binding, key version, and redacted logs.
- Document rotation, refresh, revocation, and incident response.
- Test tamper rejection, wrong-user/provider binding, expiry, and revocation.
**Evidence:** connector lifecycle tests pass; production OAuth onboarding remains approval-gated.

## Days 9–12 — Planner, capability registry, MCP
- Accept Bengali/Banglish goals and return typed plans with assumptions, sources, permissions, risks, and quota needs.
- Add versioned capability registry with JSON Schema, scopes, risk, limits, confirmation, and idempotency.
- Add MCP adapter boundary; reject arbitrary tool/URL execution.
- Add durable task IDs, idempotency keys, task events, and state machine.
- Add quota-aware scheduler, Retry-After handling, backoff, and consent-preserving fallback.
**Evidence:** unauthorized, unknown, malformed, duplicate, and over-quota operations are rejected or safely resumed.

## Days 13–16 — GitHub execution and Security Gate
- Implement repository selection and permission preview.
- Create branch/commit only after user confirmation.
- Add reusable GitHub Actions workflow with least privilege.
- Run lint/typecheck, unit tests, production build, Gitleaks, Semgrep, OSV-Scanner, optional Playwright.
- Avoid privileged untrusted-PR workflows; no deploy secrets in PR jobs.
- Publish a structured report bound to exact SHA.
**Evidence:** candidate branch builds and gate report identifies pass/fail/not-run for every check.

## Days 17–20 — Independent verification and Pages deploy
- Verify webhook signature and delivery/replay ID when webhook is used.
- Independently re-fetch GitHub run/jobs via GitHub API.
- Verify repository, workflow, run ID, event/ref, exact SHA, conclusion, required jobs.
- Fail closed on missing, stale, cancelled, mismatched, or failed checks.
- Deploy through protected GitHub Environment with narrowly scoped Cloudflare token.
- Deploy exact tested SHA only after user approval.
- Verify Pages deployment metadata and live URL independently.
**Evidence:** failed/mismatched/stale runs cannot deploy; a passing verified run deploys the matching SHA.

## Days 21–23 — Secure generated /admin
- Generate Super Admin / Editor / User permission matrix.
- Enforce server-side role and ownership checks on every API/action.
- Add deny-by-default rules, audit events, CSRF, schema validation, output encoding, rate limits.
- Test unauthenticated, direct API, cross-user, privilege-escalation, and unauthorized-write cases.
- Add Postgres RLS as defense in depth where appropriate; test using non-owner runtime role.
**Evidence:** unauthorized direct API requests fail even when UI guards are bypassed.

## Days 24–26 — Drive backup and recovery
- Add minimum-scope Drive connector and user-selected destination.
- Archive clean source, lockfile, manifest, commit SHA, safe deployment metadata.
- Exclude .env files, tokens, keys, credentials, local state, caches, and private runtime data.
- Verify uploaded file ID, size, checksum/manifest, and revision.
- Add idempotent retry and separate backup/deployment statuses.
- Record last known-good deployment and test rollback/redeploy.
**Evidence:** independently verified secret-free backup and rollback to a previously verified release.

## Days 27–30 — Liquid UI and end-to-end proof
- Add Cloud-Mesh workspace route without replacing current GHOST AI chat UI.
- Support Bengali/Banglish goal intake and plan review.
- Show permissions, task progress, quota/unknown state, CI evidence, deployment, backup, and recovery status.
- Test duplicate webhook/task, partial failure, provider outage, cold start, and resume.
- Run full loop twice using fresh test projects/accounts.
- Update CURRENT_STATE, IMPLEMENTATION_LOG, PROJECT_STATE, and acceptance checklist.
**Evidence:** two clean runs, each tied to exact SHA, passing gate, verified Pages deployment, and checksum-verified Drive backup.

## Priority if time is constrained
1. GitHub branch + Actions gate + API verification.
2. Exact-SHA Cloudflare Pages deployment with explicit approval.
3. Google Drive backup with secret exclusion and checksum.
4. Better Auth + encrypted provider vault.
5. Secure /admin RBAC.
6. Liquid UI polish.

Do not weaken security to meet a calendar target.

## Later phases
Student simulators and Socratic learning; Public mini-apps and document navigator; authorized defensive cybersecurity audit and safe labs; additional database adapters; local tiny models and user-owned GPU jobs; 3D/media pipeline. Suspicious-file detonation and untrusted code execution require separate isolation and safety designs.
