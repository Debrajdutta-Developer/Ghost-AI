# GitHub Actions Security Gate

**Status:** Implemented in PR #15 as a draft code slice. Not configured or deployed.

## Trust model

1. The authenticated owner explicitly approves a gate request for an exact 40- or 64-character commit SHA.
2. The Worker verifies that SHA exists in the configured repository, creates a unique temporary branch at exactly that SHA, and dispatches the gate workflow from that ref.
3. A server-owned PostgreSQL record stores repository, workflow ID, SHA, dispatch ref, owner, idempotency key and state.
4. The GitHub `workflow_run` webhook is verified against the raw-body HMAC signature. The signed run event is correlated with the expected record by repository, workflow ID, exact SHA and run ID.
5. The Worker independently fetches the run through the GitHub Actions API and checks repository, workflow ID, run ID, event, conclusion and SHA before recording a verified result.
6. The temporary ref is deleted after a successful or confirmed failed terminal run. A transient GitHub API failure returns a retryable response; it is not recorded as a verified result.

A webhook alone never authorizes deployment.

## Worker routes

- `POST /api/v1/security-gates/dispatch` — authenticated, explicit `confirm: true`, commit SHA and idempotency key required.
- `POST /webhooks/github/actions` — public GitHub webhook endpoint; HMAC validation and independent GitHub API verification are mandatory.

Dispatch uses a short-lived GitHub App installation token scoped to Actions:write and Contents:write. A database-backed dispatch lease prevents concurrent duplicate dispatches. Expected runs are stored in `cloud_mesh.security_gate_runs` (migration 006); owner-facing operations use RLS and webhook operations use narrowly scoped SECURITY DEFINER functions.

## Workflows

- `.github/workflows/cloud-mesh-security-gate.yml` checks out the exact SHA and runs Gitleaks, Semgrep, OSV-Scanner, TypeScript validation, tests, production build and Python tests. The gate job has no deployment credentials.
- `.github/workflows/deploy-verified-pages.yml` is a separate manual deployment workflow. It rechecks the exact successful gate run and commit SHA, builds without Cloudflare credentials, uploads a static artifact, then uses a separate protected deployment job. The Cloudflare token is only present in the final upload step.
- `.github/workflows/rollback-cloudflare-pages.yml` is a separate manual rollback workflow. It verifies the target is a successful production deployment with the supplied exact commit SHA before calling Cloudflare's rollback API.

## Required setup before use

1. Review and merge the PR chain so the workflow files exist on the repository default branch. PR #15 remains draft and unmerged.
2. Create a GitHub App installed only on this repository, with Actions:write and Contents:write permissions. Configure App ID, installation ID and PKCS#8 private key as Cloudflare Worker secrets.
3. Configure Worker bindings: `GHOST_GITHUB_REPOSITORY`, `GITHUB_SECURITY_GATE_WORKFLOW_ID`, `GITHUB_WEBHOOK_SECRET`, Hyperdrive and vault keyring. Subscribe the GitHub App webhook to `workflow_run` and point it to `/webhooks/github/actions`.
4. Configure the GitHub `production` environment with required reviewers. Add Cloudflare Pages secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_PAGES_PROJECT`. The token needs Pages Write permission for deploy/rollback.
5. Run disposable-environment end-to-end tests before enabling production dispatch or deployment.

No GitHub App, webhook secret, Cloudflare secret, protected environment, Worker deployment, Pages deployment, production database migration, merge or production action was performed.

Cloudflare's documented rollback endpoint is a destructive production operation requiring Pages Write permission: https://developers.cloudflare.com/api/pages/deployments/methods/rollback/.


## Privileged database function execution

Migration `008_restrict_security_definer_execution.sql` revokes PUBLIC execution on the OAuth-state and security-gate `SECURITY DEFINER` functions, then grants execution only to the restricted `ghost_approval_runtime` role when that role exists. CI asserts that PUBLIC has no execute grant while the runtime role retains the required access. Provision the same restricted role before applying production migrations; do not grant these functions to broad or browser-facing roles.


## Restricted Worker role privileges

Migration `009_runtime_role_privileges.sql` grants schema usage, table CRUD, sequence access, and the four required privileged-function EXECUTE grants to the restricted runtime roles when present: `ghost_ai_source_runtime` and `ghost_approval_runtime`. It also sets default privileges for future Cloud-Mesh tables and sequences. Neither role is granted `BYPASSRLS`; owner isolation remains enforced by RLS. CI checks the effective privileges of its runtime connection.


## Restricted Worker database role

Migration `009_runtime_role_privileges.sql` grants schema usage, table CRUD, sequence access and the required privileged-function execution to the restricted runtime roles when present: `ghost_ai_source_runtime` and `ghost_approval_runtime`. It also sets default privileges for future Cloud-Mesh tables and sequences. Row-level security remains enforced. CI checks the effective grants of its runtime connection.
