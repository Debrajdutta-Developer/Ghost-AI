# Personal Cloud-Mesh AI-OS — Revised Architecture v1.1

**Status:** Accepted target architecture; runtime implementation is phased and has not started.
**Category:** Consumer BYOC / Liquid AI Operating System.
**Principle:** AI is a Cloud Conductor, not a Cloud Landlord.

## 1. Product proof

The first release proves one complete, repeatable workflow:

Bengali/Banglish goal → research and plan → explicit approval → GitHub branch → GitHub Actions security gate → verified Cloudflare Pages deployment → verified Google Drive backup → evidence report.

This is not a promise of unlimited free compute or storage. Provider quotas, cold starts, suspension, rate limits, and terms remain applicable.

Render/Vercel inventory connections do not provide AI inference compute. Model hosting requires a separately provisioned runtime that fits the provider's resource and plan limits; unknown quota remains unknown.

## 2. Target architecture

Mobile/browser Liquid UI
- Goal intake, permission review, live progress, evidence report
- Bengali/Banglish support
        |
        v
Better Auth application identity and secure session
        |
        v
Cloudflare Workers + Hono control plane
- Intent and policy
- Task orchestration and state machine
- OAuth vault API
- Capability registry and MCP router
- Idempotency, quota scheduler, retry and recovery
- Audit API and webhook receiver
        |
        +------------------------------+
        |                              |
        v                              v
User-owned GitHub                User-owned cloud services
- Repository branch              - Cloudflare Pages
- Commit                         - Google Drive
- GitHub Actions                 - Render service inventory (read-only)
                                  - Vercel project inventory (read-only)
                                  - Future provider adapters
- Build, tests, scanners
        |                              |
        +---------------+--------------+
                        |
                        v
             Independent verification
       GitHub API / Pages metadata / Drive checksum
                        |
                        v
                Evidence report

Neon PostgreSQL stores application identity/session data, connector metadata, tasks/events, idempotency records, security-gate results, deployment/backup metadata, and audit events.
 
## 3. Existing GHOST AI boundary

GHOST AI remains the research-intelligence foundation. Cloud-Mesh is an additive module, not a replacement.

Preserve existing research, source retrieval, citation validation, evidence, model-provider workflows, and the current chat UI. The current production app remains on Render + Express until a separate Workers migration is tested and explicitly approved. Do not treat this target architecture as a completed migration.

Do not mix model API keys with provider OAuth tokens. Never expose tokens in prompts, browser storage, client bundles, Git, logs, or backup archives.

## 4. Control plane vs execution plane

### Control plane — Cloudflare Workers + Hono

Workers handle short-lived control-plane requests:
- authenticate application sessions;
- validate user consent and provider grants;
- turn a goal into a structured plan and permission manifest;
- create and update durable task state;
- resolve only registered, versioned capabilities;
- enforce quotas, rate limits, idempotency, retries, and state transitions;
- receive webhooks and verify authenticity;
- independently query provider APIs before accepting completion;
- expose progress, audit history, and evidence.

Workers are not Linux build runners. Do not run arbitrary shell commands, package installation, Semgrep, Gitleaks, OSV-Scanner, Vitest, or Playwright in Workers.

### Execution plane — user-authorized GitHub Actions

GitHub Actions performs checkout of the exact candidate SHA, lockfile-based dependency install, lint/type checks, tests, production build, Gitleaks, Semgrep, OSV-Scanner, optional Playwright, and structured report publication.

## 5. GitHub Actions Security Gate

Pipeline:
1. User approves repository and requested changes.
2. Create feature branch and candidate commit.
3. GitHub Actions installs dependencies, lints, type-checks, tests, and builds.
4. Run Gitleaks, Semgrep, OSV-Scanner, and optional Playwright.
5. Publish a bounded structured report.
6. Verify webhook signature and replay/delivery ID if webhook is used.
7. Independently re-fetch run and jobs through GitHub API.
8. Policy returns PASS, FAIL, or INCOMPLETE.
9. User approves deployment.
10. Deploy exactly the verified commit SHA.

Required security rules:
- Webhook is a notification, never proof. Verify HMAC signature against the raw request body, enforce replay window where supported, and persist delivery ID.
- Verify repository ID, workflow ID/path, run ID, event type, branch/ref, head SHA, conclusion, every required job, and report/artifact metadata through GitHub API.
- Reject stale, cancelled, skipped, timed-out, mismatched, or incomplete runs.
- Bind gate result to an immutable commit SHA. Never deploy a branch name or latest pointer.
- Avoid privileged pull_request_target workflows that check out or execute untrusted pull-request code.
- Never expose deployment secrets to untrusted PR code.
- Use read-only workflow permissions by default; grant narrow write permission only to the job that needs it.
- Put deployment secrets only in a protected GitHub Environment with approval.
- Pin third-party Actions to reviewed immutable commit SHAs where practical.
- Add job timeouts, concurrency controls, bounded artifacts, and retention.
- Fail closed when a required scanner, test, report, or API verification is missing.
- Scanner pass is evidence, not proof of zero vulnerabilities.

### Cloudflare Pages deployment

MVP preference: deploy from GitHub Actions using a narrowly scoped Cloudflare API token stored as a GitHub Actions secret in a protected Environment. It becomes available only after checks pass and approval is granted.

Alternative: Cloudflare Git integration from a protected production branch, but merge/promote only after exact commit verification and approval. Verify deployment metadata and URL independently.

Never store deploy tokens in generated source, Worker source, browser storage, repository files, or build artifacts. Onboarding must explain scope, storage, revocation, and rotation.

## 6. Better Auth + Neon identity

Better Auth + Neon PostgreSQL is the initial application identity choice. It is not implemented yet. A disposable-branch proof of concept must pass before production use.

Separate three concepts:
- Better Auth application sign-in/session.
- GitHub repository authorization.
- Google Drive authorization.

A GitHub login token must not silently become a repository-write token. Drive is a separate, independently revocable connection.

Required configuration and tests:
- Review Better Auth schema migrations and apply them to a disposable Neon branch first.
- Use a dedicated least-privilege runtime DB role, not the Neon owner credential.
- Use pooled connections where appropriate; handle Neon scale-to-zero cold starts and transient connection failures.
- Configure production cookies with Secure, HttpOnly, correct SameSite, domain, path, and expiry.
- Protect state-changing requests against CSRF.
- Validate OAuth state/nonce and exact callback URL allowlists.
- Rate-limit login, callback, session, and recovery endpoints.
- Implement session expiry, refresh/rotation, logout, server-side revocation, and account deletion/export.
- Keep auth and OAuth client secrets in deployment secret stores.
- Document secret rotation, rollback, and incident revocation.
- Test callback mismatch, state replay, cookie flags, session fixation, expired/revoked sessions, and cross-user access.
- Back up and test restore of identity data before production migration.

## 7. Encrypted OAuth vault

Do not create a production vault until the cryptographic lifecycle is designed and tested.

- Use a vetted authenticated-encryption library, such as a maintained AES-256-GCM implementation. Never invent cryptography.
- Keep encryption keys outside Neon and separate from ciphertext backups.
- Store ciphertext, nonce/IV, authentication tag as required, key version, provider, provider account reference, granted scopes, expiry, rotation timestamp, and revocation state.
- Bind encryption context/AAD to user ID, provider, and connection ID to prevent ciphertext substitution.
- Redact tokens and sensitive callback payloads from logs.
- Implement key rotation, refresh, revoke, disconnect, and incident response.
- Never pass provider tokens into model context or client-side state.

## 8. Neon isolation and data model

Observed production Neon currently contains the GHOST AI source-snapshot table. Cloud-Mesh and Better Auth tables are not present.

Before implementation choose either a separate Neon project or a dedicated cloud_mesh schema with strict ownership and privileges. Test the choice on a disposable branch. A schema name alone does not provide tenant isolation.

Proposed logical entities:
- Better Auth user/session/account/verification tables;
- provider_connections and provider_capabilities;
- tasks, task_events, and idempotency_keys;
- security_gate_runs;
- deployments and backups;
- audit_events.

Required: tenant ownership constraints, least-privilege runtime and migration roles, indexes, retention, export/delete semantics, migration diff review, backup and restore test, and rollback plan. Do not store raw source archives or secret material in Neon when user-owned storage is appropriate.

## 9. Capability registry and MCP router

MCP is a protocol adapter, not a blanket trust grant. No generic arbitrary API proxy.

Each capability declares:
- stable ID, version, provider, and description;
- input/output JSON Schema;
- required scopes and account ownership;
- read/write classification and risk tier;
- timeout, payload limit, rate/quota behavior;
- whether confirmation is mandatory;
- idempotency and compensation/rollback behavior.

The model may propose a capability ID and typed arguments. Server validates registry membership, schema, user grant, policy, and approval before execution. No arbitrary URL, SQL, shell, or unregistered tool execution.

Third-party MCP servers are untrusted until publisher, source, permissions, data handling, and schemas are reviewed. Users see permissions and can revoke plugins.

## 10. Idempotency, quotas, retries, and recovery

### Idempotency
- Every user intent gets a durable task ID; every external write gets a scoped idempotency key.
- Persist task state before side effects.
- Enforce uniqueness by user, task, provider, operation, and idempotency key.
- Persist webhook delivery IDs and ignore duplicates.
- Before retrying an ambiguous timeout, query provider state.
- Never blindly retry non-idempotent operations.

### Quota-aware scheduler
- Record known/estimated/unknown quota, rate-limit headers, Retry-After, plan tier, cold-start/suspension state, and observation time.
- Distinguish known quota from estimates and unknown values.
- Use bounded backoff with jitter and respect Retry-After.
- Fallback only to a provider with equivalent capability, valid user authorization, compatible data handling, and explicit approval for data movement.
- Never silently move private user data to another provider.
- Show degraded/blocked status rather than pretending the task is running.

### Recovery and rollback
- Persist task stages and external resource IDs.
- Define compensating actions for provider writes where possible.
- Keep last known-good deployment ID and tested commit SHA.
- Rollback by redeploying a previously verified artifact/commit, not by blindly reverting database data.
- Database migrations have a separate backup and forward-fix/restore strategy.
- Resume partial tasks without duplicating branch, commit, deployment, or backup.
- Production rollback requires user approval unless a bounded emergency policy was explicitly configured.

## 11. Secure generated /admin

An admin UI is not an authorization boundary.

MVP minimum:
- server-side authentication on every admin API/action;
- server-side role and ownership checks on every protected operation;
- deny-by-default Super Admin / Editor / User permission matrix;
- tenant/user ownership checks for every record;
- client route guards are UX only;
- audit privileged actions;
- CSRF for cookie-authenticated writes, schema validation, output encoding, and rate limits;
- tests for unauthenticated access, cross-user access, role escalation, direct API access, and unauthorized writes;
- never trust a client-supplied role.

Use Postgres RLS as defense in depth where appropriate, tested with a non-owner runtime role. Table owners may bypass RLS unless configured otherwise. Firebase Security Rules are a future adapter and must be independently tested.

## 12. Google Drive backup

- Request minimum Drive scope and let user choose destination folder.
- Create a versioned source archive from a clean commit.
- Include source, lockfile, manifest, source SHA, and safe deployment metadata.
- Exclude .env files, credentials, tokens, private keys, local state, caches, build secrets, and private runtime data.
- Do not include database dumps or user data by default.
- Calculate checksum before upload; verify Drive file ID, size, checksum/manifest, and revision after upload.
- Keep backup status separate from deployment status.
- Make retries idempotent; support disconnect/revoke.

## 13. Liquid UI and Magic Loop

Four profiles are presentation/workflow presets sharing one policy and task engine:
- Developer: goal planner, repository, diff, CI, cloud topology, preview, deployment evidence.
- Student: lesson, simulator, lab task, viva, portfolio evidence.
- Cybersecurity: authorized scope, defensive findings, remediation, audit, safe lab.
- Public: minimal voice/action, mini-apps, document/form navigator.

Phase-1 builds only the Developer Magic Loop and adds a separate Cloud-Mesh route. Existing GHOST AI chat UI remains unchanged. Selecting a mode never grants permission.

Magic Loop:
1. User enters Bengali/Banglish goal.
2. Planner returns assumptions, sources, design direction, file plan, provider needs, quota notes, and risk.
3. User approves exact actions.
4. Create GitHub branch and candidate code.
5. Generate app and server-enforced /admin RBAC where needed.
6. Run GitHub Actions tests, build, and scanners.
7. Verify webhook/API evidence and exact commit SHA.
8. User approves deployment.
9. Cloudflare Pages deploys exact verified SHA.
10. Verify deployment metadata and live URL.
11. Upload source archive to user Drive and verify checksum.
12. Show source commit, scan/test results, deployment ID/URL, backup ID/checksum, and limitations.

## 14. Phase-1 exclusions

No arbitrary malware detonation, untrusted file execution, general remote shell, GPU notebook orchestration, multi-database provisioning, full 3D/video pipeline, autonomous production deployment, multiplayer mediation, or full offline model runtime. These require separate threat models and acceptance criteria.

## 15. Production migration rule

As of 2026-12-10, existing GHOST AI remains on Render + Express and the existing Neon database. This document defines the target architecture; it does not claim Better Auth, Workers, GitHub connector, Pages deployment, or Drive backup is implemented.

Build in isolated feature branches and test projects. Production schema migrations, OAuth onboarding, Render changes, routing changes, merges, and deployments require explicit approval.
