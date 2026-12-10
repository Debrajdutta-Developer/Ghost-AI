# 30-Day MVP Roadmap

## Goal

Prove one repeatable BYOC vertical slice:

**Bengali/Banglish goal → plan → user-authorized GitHub branch → generated app → GitHub Actions security gate → verified Cloudflare Pages deployment → Google Drive backup → evidence report.**

This is a solo-builder plan, not a promise that every provider approval or OAuth review will complete within 30 calendar days. If a provider blocks access or requires manual verification, record the blocker instead of faking completion.

## Phase 0 — Baseline and safety (Days 1–2)

- [x] Inspect GHOST AI repository, Render service, and Neon project.
- [x] Record current production and PR state.
- [x] Create this architecture dossier.
- [ ] Review and approve the target architecture.
- [ ] Decide whether Cloud-Mesh uses a separate Neon project or dedicated schema.
- [ ] Define exact GitHub and Google scopes.

**Exit:** architecture and permissions approved; no production data changed.

## Phase 1 — Foundation (Days 3–7)

- [ ] Create isolated Cloud-Mesh module boundary in the repository.
- [ ] Add typed domain models for provider connection, capability, task, event, approval, gate result, deployment, and backup.
- [ ] Add Hono/Workers control-plane prototype in an isolated package or directory.
- [ ] Add Better Auth proof-of-concept against a disposable Neon branch.
- [ ] Add Zod schemas and unit tests.
- [ ] Add request IDs, structured redacted logs, and idempotency model.

**Exit:** local/CI tests pass; no production OAuth or database migration.

## Phase 2 — GitHub connector and execution (Days 8–13)

- [ ] Define separate app sign-in and GitHub resource authorization.
- [ ] Implement minimum-scope GitHub connection.
- [ ] Implement repository selection and permission display.
- [ ] Create branch and commit only after user confirmation.
- [ ] Add a reusable GitHub Actions workflow template.
- [ ] Verify workflow run and exact commit SHA via GitHub API.
- [ ] Handle retries and duplicate events idempotently.

**Exit:** a sample repository can be branched and validated without production deployment.

## Phase 3 — Security Gate (Days 14–18)

- [ ] Gitleaks.
- [ ] Semgrep.
- [ ] OSV-Scanner.
- [ ] Existing project unit tests.
- [ ] Production build.
- [ ] Optional Playwright browser test.
- [ ] Structured gate report with pass/fail/not-run.
- [ ] Fail closed on critical findings or missing result.
- [ ] Ensure secrets are unavailable to untrusted PR code.
- [ ] Test webhook replay, duplicate delivery, and commit mismatch.

**Exit:** failed or mismatched runs cannot progress to deployment.

## Phase 4 — Cloudflare deployment (Days 19–22)

- [ ] Implement Cloudflare Pages adapter.
- [ ] Create or select a Pages project only with user confirmation.
- [ ] Deploy only a verified commit from a protected environment.
- [ ] Capture deployment ID, commit SHA, URL, and status.
- [ ] Verify the deployed URL and deployment metadata independently.
- [ ] Add rollback/redeploy of the previous verified commit.

**Exit:** a tested sample app is live and traceable to its source commit.

## Phase 5 — Google Drive backup (Days 23–25)

- [ ] Implement Google Drive OAuth with minimum scopes.
- [ ] Encrypt tokens server-side; keep key outside DB.
- [ ] Create versioned source archive without secrets.
- [ ] Upload archive to a user-selected Drive folder.
- [ ] Verify file metadata/checksum after upload.
- [ ] Implement disconnect/revoke and backup retry.

**Exit:** backup can be verified without including `.env`, OAuth tokens, or deployment secrets.

## Phase 6 — Liquid UI and reliability (Days 26–30)

- [ ] Add Cloud-Mesh workspace as an additive UI route.
- [ ] Keep existing GHOST AI chat UI unchanged.
- [ ] Support Bengali/Banglish goal intake.
- [ ] Show plan, permissions, progress, provider status, quotas, and evidence.
- [ ] Add failure recovery and task resume.
- [ ] Run end-to-end test from a clean test account/repository.
- [ ] Update all handoff and implementation logs.

**Exit:** the Magic Loop passes repeatedly and can be audited end-to-end.

## Solo-builder prioritization

If time becomes constrained, preserve this order:
1. GitHub branch + Actions security gate.
2. Verified Cloudflare Pages deployment.
3. Google Drive backup.
4. Better Auth and encrypted connector vault.
5. Liquid UI polish.

Do not skip security controls to hit a date. Defer UI polish or optional providers instead.

## Later phases

- Phase 2: Student simulators, Public mini-apps, more provider adapters, Firebase/MongoDB.
- Phase 3: local tiny models, optional user-owned GPU jobs, richer research/design asset workflows.
- Separate future threat model: isolated defensive cyber ranges and suspicious-file triage. No untrusted code detonation in Phase-1.
