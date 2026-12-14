# Personal Cloud-Mesh AI-OS — Target Architecture

## 1. Product definition

Personal Cloud-Mesh AI-OS is a **user-owned infrastructure orchestration layer**. It converts a user's natural-language goal into a permissioned, observable, verifiable workflow across cloud services owned or explicitly authorized by that user.

It is not another general chatbot and it does not promise unlimited free compute. It is a Cloud Conductor: providers own and operate infrastructure; the AI plans and coordinates work within provider limits.

## 2. Relationship to existing GHOST AI

GHOST AI already has a research-intelligence core:
- intent classification and model routing;
- research/source retrieval and citation validation;
- evidence and verification workflows;
- a provider-neutral model interface;
- security policy and human-approval primitives.

Cloud-Mesh should reuse these capabilities where appropriate, but remain a separately bounded module:
- Do not replace or destabilize the existing research domain model.
- Do not mix provider tokens with AI model API keys.
- Do not put OAuth credentials in prompts, browser storage, localStorage, or Git.
- Do not change the existing chat composer or chat UI without explicit user approval.
- Keep Cloud-Mesh task execution, provider state, and audit records separate from research evidence records.

## 3. Logical system

```text
Mobile / Browser Liquid UI
          |
          v
Intent + Policy Gateway
          |
          +---- User Session / Consent
          |
          v
Cloudflare Workers Control Plane
          |
          +---- Task Orchestrator
          +---- Provider Capability Registry
          +---- MCP Tool Router
          +---- Quota / Idempotency / Retry
          +---- Audit API
          |
          +----------------------------+
          |                            |
          v                            v
User GitHub Actions              User Cloud Providers
(Build/Test/Security)             (Pages / Drive / DB)
          |                            |
          +-------------+--------------+
                        |
                        v
             Evidence / Verification
                        |
                        v
                 User-facing report

Neon PostgreSQL:
- Cloud-Mesh application state
- connector metadata (never raw tokens in plaintext)
- task state and idempotency keys
- security-gate results
- append-only audit metadata
```

## 4. Control plane vs execution plane

### Control plane

Initial target: Cloudflare Workers + Hono.

Responsibilities:
- authenticate the user session;
- validate connector ownership and consent;
- classify task risk and required permissions;
- create and update durable task records;
- select only tools present in the user's capability grants;
- enforce rate limits, quotas, timeouts, retries, and idempotency;
- receive and verify provider/workflow events;
- return task state and evidence to the UI.

Do not run package installation, arbitrary shell commands, Semgrep, Gitleaks, OSV-Scanner, Vitest, or Playwright inside Workers. The Worker is a control plane, not a Linux build runner.

### Execution plane

For the first developer workflow, use the user's GitHub Actions runner:
- create a branch in a user-authorized repository;
- write code only to that branch;
- run dependency install, tests, build, and security checks in GitHub Actions;
- publish a structured result;
- verify workflow identity, run ID, commit SHA, conclusion, and artifact metadata through GitHub's API;
- deploy only the exact commit that passed the gate and was approved.

GitHub Actions results are not trusted merely because a webhook says success. Verify webhook signature where used, then independently query GitHub API. Bind the result to the exact repository, workflow, run ID, commit SHA, and protected environment.

## 5. Provider contract

Use capability-based provider adapters. Do not expose a generic arbitrary API proxy.

Example conceptual interface:

```ts
interface CloudProvider {
  readonly id: string;
  getCapabilities(): Promise<ProviderCapability[]>;
  getConnectionStatus(): Promise<ConnectionStatus>;
  healthCheck(): Promise<HealthStatus>;
  getQuota(): Promise<QuotaStatus>;
  execute(task: ApprovedProviderTask): Promise<ProviderTaskResult>;
  revoke(): Promise<void>;
}
```

Initial provider adapters:
1. GitHub — repository branch/commit/workflow status.
2. Cloudflare — Pages project/deployment.
3. Google Drive — user-owned backup.
4. Neon — application database metadata and approved provisioning operations.

A capability must declare:
- stable capability ID and version;
- required OAuth scope/permission;
- read vs write classification;
- risk tier;
- input/output JSON schema;
- timeout and maximum payload;
- whether user confirmation is mandatory;
- idempotency behavior.

Never let an LLM invent a provider action or call arbitrary URLs. The model may propose a capability ID; the server resolves it against a strict registry and validates the request.

## 6. OAuth and identity model

Authentication and provider authorization are separate concepts.

- Better Auth + Neon is the initial app identity/session candidate.
- GitHub sign-in and GitHub repository access must use separate OAuth clients/permissions or a GitHub App installation flow. A login token must not silently become a repository-write token.
- Google Drive authorization is a separate consent and token record.
- Ask only for minimum required scopes.
- Store provider tokens server-side using authenticated encryption with a key held outside the database (for example, a deployment secret or managed key service).
- Store ciphertext, key version, provider, subject/account reference, granted scopes, expiry, and rotation metadata. Never store plaintext tokens in logs or model context.
- Use secure, HttpOnly, SameSite cookies for application sessions.
- Implement CSRF protection, state/nonce validation, callback URL allowlists, token expiry handling, revocation, and account disconnect.
- A provider connection must be revocable independently from the user's application login.
- Do not implement a custom cryptographic algorithm.

For the MVP, do not create an OAuth vault until the encryption-key lifecycle, rotation, backup/restore, and incident-revocation procedures are documented and tested.

## 7. Data model boundary

The existing Neon database currently contains the GHOST AI source-snapshot table only. Do not add Cloud-Mesh tables to `public` casually.

Proposed logical namespace:
- `cloud_mesh.users` / Better Auth-owned identity tables (subject to Better Auth schema support and migration review);
- `cloud_mesh.provider_connections`;
- `cloud_mesh.provider_capabilities`;
- `cloud_mesh.tasks`;
- `cloud_mesh.task_events`;
- `cloud_mesh.security_gate_runs`;
- `cloud_mesh.deployments`;
- `cloud_mesh.backups`.

Before implementation:
- decide whether to use a separate Neon project or a dedicated schema in the existing project;
- use a non-owner runtime role with minimum grants;
- design ownership constraints and tenant isolation;
- add indexes, retention, and export/delete behavior;
- test migrations on a disposable branch;
- take and verify a backup;
- obtain explicit approval before production migration.

Never mix OAuth ciphertext with user-facing task output. Do not store raw source files in Neon when user-owned Drive or repository storage is appropriate.

## 8. Security gate on GitHub Actions

Suggested job sequence:
1. checkout the exact candidate commit;
2. install dependencies with lockfile enforcement;
3. secret scan (Gitleaks);
4. static analysis (Semgrep);
5. dependency advisory scan (OSV-Scanner);
6. unit/integration tests (Vitest or existing test runner);
7. production build;
8. optional browser tests (Playwright);
9. upload a bounded structured report;
10. wait for user approval before production deployment.

Security constraints:
- Do not expose deployment secrets to untrusted pull-request code.
- Avoid privileged `pull_request_target` workflows that check out untrusted code.
- Use read-only permissions by default; grant write permissions only to the exact job that needs them.
- Deploy only from a trusted, protected branch/environment after successful checks.
- Pin third-party Actions to immutable commit SHAs where practical.
- Set job timeouts, concurrency groups, and artifact retention.
- Treat scanner output as evidence, not proof of total security.
- Fail closed on critical policy failures or missing results.

## 9. Cloudflare Workers constraints

Workers handle short control-plane requests only. Long-running builds, dependency installation, browser automation, and scanners belong on GitHub Actions or another user-authorized execution environment.

The scheduler must understand:
- CPU/request limits;
- provider quotas and API rate limits;
- cold starts and scale-to-zero;
- retry-after headers;
- per-user budgets;
- provider outages;
- duplicate webhook delivery;
- partial completion and compensation.

No promise of unlimited free usage. Display provider quota status and uncertainty. If a provider cannot expose quota, label it unknown.

## 10. The Magic Loop — MVP vertical slice

```text
Bengali/Banglish goal
  -> intent + permission plan
  -> user confirms project and actions
  -> research/design plan
  -> create branch in user's GitHub repository
  -> generate app + protected /admin scaffold
  -> GitHub Actions tests + security gate
  -> verify exact run and commit
  -> user approves deployment
  -> Cloudflare Pages deploys tested commit
  -> Google Drive receives source backup
  -> verify live URL + backup + audit record
```

The first proof should be a small static or low-risk portfolio app. Do not promise arbitrary production-ready apps in seconds.

## 11. Liquid UI boundary

The four workspace profiles are presentation and workflow profiles, not separate agents with independent permissions:
- Developer: project, code diff, CI, preview, cloud topology.
- Student: concept, simulator, lab task, learning evidence.
- Cybersecurity: authorized asset scope, defensive findings, remediation and audit.
- Public: simple voice/action flows, documents and personal mini-apps.

For the initial GHOST AI integration, preserve the existing chat UI. The Cloud-Mesh workspace can be an additive route/module. Intent selection never grants permissions.

## 12. Deferred capabilities

Not part of the first vertical slice:
- arbitrary malware detonation or untrusted file execution;
- general-purpose cloud shell;
- GPU notebook orchestration;
- multiple database vendors at once;
- full 3D/video generation pipeline;
- autonomous production changes without approval;
- multiplayer confidential mediation;
- offline local-model runtime.

These require separate threat models, isolation designs, and measurable acceptance tests.
