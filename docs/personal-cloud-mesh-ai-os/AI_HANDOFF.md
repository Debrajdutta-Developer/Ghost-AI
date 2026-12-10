# AI / Coding-Agent Handoff Protocol

This file is mandatory for every ChatGPT, Google AI Studio, Gemini, Claude, Codex, or other coding-agent session that touches this initiative.

## 1. Mandatory reading order

1. `docs/PROJECT_STATE.md`
2. `docs/personal-cloud-mesh-ai-os/README.md`
3. `docs/personal-cloud-mesh-ai-os/CURRENT_STATE.md`
4. `docs/personal-cloud-mesh-ai-os/ARCHITECTURE.md`
5. `docs/personal-cloud-mesh-ai-os/DECISIONS.md`
6. `docs/personal-cloud-mesh-ai-os/ROADMAP.md`
7. `docs/personal-cloud-mesh-ai-os/MVP_ACCEPTANCE.md`
8. `docs/personal-cloud-mesh-ai-os/IMPLEMENTATION_LOG.md`

Do not rely only on this dossier. It is a handoff index and baseline, not a substitute for checking the live systems.

## 2. Before every work session

- Fetch the current GitHub default branch and latest commit.
- List open PRs and identify any PR that touches the same files or architecture.
- Check the relevant workflow runs for the current PR head SHA.
- Inspect the current Render service branch, auto-deploy setting, latest live deployment, and health-check configuration.
- Inspect Neon project/branch/schema state with read-only queries first.
- Compare actual state with `CURRENT_STATE.md`; update the file if it is stale.
- Identify the exact task and its scope before editing.

## 3. Change discipline

- Use a feature branch; do not commit directly to `main`.
- Do not merge a PR unless the user explicitly asks.
- Do not deploy, change Render configuration, rotate keys, update secrets, or mutate production database schema without explicit user approval.
- Never access, print, or copy secret values into chat or docs.
- Never create credentials or request broader OAuth scopes than the current task requires.
- Never install an untrusted MCP server or plugin without reviewing its source, permissions, and tool schemas.
- Do not run arbitrary user-generated code on the control plane.
- Do not use a model-generated claim as proof of test, scan, deployment, or backup success.
- Preserve existing GHOST AI research workflows and current chat UI.
- Keep security workflows defensive and authorized.

## 4. Verification discipline

For each implementation:
- inspect the diff;
- run relevant unit tests and type checks;
- run build;
- inspect GitHub Actions status for the exact head SHA;
- verify provider state through its API;
- record limitations and skipped checks;
- never label a task complete if required verification is missing.

For external writes, verify the resulting object/resource and its identity. For deployment, verify exact commit SHA and live URL. For Drive backup, verify the uploaded file and checksum.

## 5. After every completed or attempted task

Update:
- `CURRENT_STATE.md` when live state changes;
- `IMPLEMENTATION_LOG.md` with date, scope, changed files, commit/PR, tests, and remaining blockers;
- `MVP_ACCEPTANCE.md` only when a criterion is actually verified;
- `docs/PROJECT_STATE.md` with a short continuity entry and a link to this dossier.

Commit the documentation update in the same feature branch or a dedicated documentation branch. Do not claim production completion when only a PR exists.

## 6. Required handoff report

Every session report must include:
1. What was inspected.
2. What was changed (exact paths).
3. Branch and commit/PR link.
4. Test/CI evidence.
5. Render/Neon impact (explicitly say “none” if none).
6. Open blockers.
7. The single next recommended task.

## 7. Safe stopping rule

If provider access, schema state, permission scope, or test results are unclear, stop before a consequential action. Record the uncertainty and ask the user for the one approval or detail needed. Do not guess.


## 9. Revised Architecture v1.1 source of truth

For all new work, the authoritative v1.1 documents are:
- `REVISED_ARCHITECTURE_V1.1.md`
- `DECISIONS_V1.1.md`
- `ROADMAP_V1.1.md`
- `MVP_ACCEPTANCE_V1.1.md`

These supersede earlier v1.0 wording where they differ. The first runtime milestone must be an isolated foundation, not a production migration. The latest known CI blocker is documented in CURRENT_STATE.md; re-check the live run before assuming it remains current.


## Handoff update — 2026-12-10

Current implementation chain:
1. PR #10: research-discovery provider-count test correction.
2. PR #11: Cloud-Mesh domain/core foundation, based on PR #10.
3. PR #12: Workers control plane, Managed Auth JWT verification, PostgreSQL task repository, idempotency ledger, RLS migration, and authenticated task approval routes; based on PR #11.
4. PR #9: architecture documentation, currently separate from the runtime chain.

PR #12 latest recorded head: `a49333398c53685e3e5cff6df8b03224a4e0065a`. CI run `48487042667` was still in progress at this handoff update; verify the exact head's run before claiming green.

Neon test branch: `cloud-mesh-auth-poc` (`br-summer-butterfly-bidqw4b6`), project `lively-night-98953647`, database `ghost_ai`. Managed Better Auth and the `cloud_mesh` tables exist only on this disposable child branch. Do not copy any returned secret key into GitHub, Worker vars, docs, or chat.

Next implementation order:
- Verify current CI and fix all failures.
- Add provider grant persistence and encrypted OAuth credential vault with key rotation.
- Configure Cloudflare Hyperdrive binding for a non-production branch and verify Worker-to-Neon queries.
- Add GitHub connector, signed webhook verification, and GitHub API run/commit/conclusion verification.
- Add exact-tested-SHA Pages deployment behind explicit approval.
- Add Google Drive backup excluding credentials and secrets.
- Add end-to-end tests and evidence report.

Hard boundaries: do not merge PRs, deploy production, alter Neon `main`, or change Render without explicit user authorization. Do not enable provider execution until authorization, idempotency, quota policy, and verification gates are complete.


## Latest security-gate update — 2026-12-10

PR #12 now includes a tested pure GitHub Actions verifier:
- HMAC-SHA256 verification of the raw `workflow_run` webhook body.
- Exact expected repository, workflow ID, run ID, push event, success conclusion, and commit SHA checks.
- Independent GitHub Actions API lookup for the same evidence.

Latest PR #12 head: `d4ef61f10bf63b6b2159d9139e0a900a262d6d7c`; CI run [48487513833](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48487513833) passed all jobs.

Still missing before deployment: expected-run database records and dispatch service, webhook route, GitHub App token issuance, OAuth vault, Hyperdrive production binding, and exact-SHA deployment. Keep PR #12 draft. No merge or production deployment.
