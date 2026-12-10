# GitHub Actions Security Gate Verifier

**Status:** Pure verification module with tests. Not yet wired to a public webhook route or deployment controller.

## Trust model

The verifier requires two independent proofs before a workflow result can be trusted:

1. Verify the raw webhook body against GitHub's `X-Hub-Signature-256` HMAC using a server-side webhook secret.
2. Correlate the signed event with a server-owned expected run record, then fetch the run directly from the GitHub Actions API and verify the exact repository, run ID, workflow ID, push event, completed/success conclusion, and commit SHA.

A signed webhook alone is not deployment authorization. The API result must match the expected run record exactly. No deployment code consumes the verifier yet.

## Module

`src/cloud-mesh/security/github-actions-verifier.ts`

- `verifyGitHubWebhookSignature` verifies HMAC-SHA256 using Web Crypto.
- `verifyGitHubActionsWebhook` verifies the signed `workflow_run` completion event and exact expected identifiers.
- `verifyGitHubActionsRunWithApi` independently fetches `GET /repos/{owner}/{repo}/actions/runs/{run_id}` and validates the API evidence.
- Failures return bounded reason codes; no token or webhook secret is returned or logged.

## Required server-owned expected record

The expected values must come from the database, never from the webhook body or browser:
- repository full name;
- workflow ID;
- run ID;
- expected commit SHA.

A future `security_gate_runs` table and dispatch service must persist these values before a workflow starts. The webhook handler must load that record using the run ID, verify the HMAC, call GitHub's API, then atomically persist the verified result.

## Current limitations

- No webhook endpoint is exposed.
- No GitHub App token issuer or credential vault exists.
- No expected-run database table or workflow-dispatch service exists.
- No Pages deployment is triggered.
- No deployment can proceed from a webhook alone.

Do not add `GITHUB_API_TOKEN` or webhook secrets to source control. They must be server-side secrets once the GitHub App / webhook setup is implemented.


## Worker dispatch and webhook integration (PR #15)

- Authenticated `POST /api/v1/security-gates/dispatch` requires explicit `confirm: true`, a full commit SHA, and an idempotency key. Repository and workflow ID come only from server bindings.
- The Worker uses a short-lived GitHub App installation token with Actions:write and Contents:write permissions. It verifies the commit exists, creates a unique temporary branch pointing exactly to that SHA, then dispatches the security-gate workflow from that branch. The workflow run's `head_sha` therefore identifies the exact commit under test.
- `POST /webhooks/github/actions` verifies the raw-body HMAC signature. Signed workflow-run events are correlated with a server-owned expected record by repository, workflow ID, exact SHA, and run ID. Completion is independently rechecked through the GitHub Actions API before the result is recorded.
- The temporary ref is deleted after a terminal result where verification permits cleanup. No deployment is triggered by webhook completion.
- Expected runs are stored in `cloud_mesh.security_gate_runs`; migration 006 adds owner RLS and narrowly scoped database functions for unauthenticated webhook correlation.
- Workflow: `.github/workflows/cloud-mesh-security-gate.yml`. It checks out the exact SHA, runs Gitleaks, Semgrep, OSV-Scanner, TypeScript tests, production build, and Python tests.
- Deployment workflow: `.github/workflows/deploy-verified-pages.yml`. It is a separate manual workflow, checks the exact successful gate run and commit SHA again, then deploys to the Cloudflare Pages project through a protected `production` GitHub environment.

## Required setup before this can run

1. Merge the reviewed PR chain so the workflow files exist on the repository default branch. This PR is intentionally still draft/unmerged.
2. Create a GitHub App installed only on this repository, with Actions:write and Contents:write permissions. Configure its App ID, installation ID, and PKCS#8 private key as Cloudflare Worker secrets.
3. Configure `GHOST_GITHUB_REPOSITORY`, `GITHUB_SECURITY_GATE_WORKFLOW_ID`, `GITHUB_WEBHOOK_SECRET`, Hyperdrive, and vault bindings on the Worker. Set the GitHub App webhook URL to `/webhooks/github/actions` and subscribe to `workflow_run`.
4. Configure GitHub's `production` environment with required reviewers and add Cloudflare Pages secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_PAGES_PROJECT`.
5. Run disposable-environment end-to-end tests before enabling production dispatch/deployment.

No GitHub App, webhook secret, Cloudflare secret, production environment approval rule, Worker deployment, Pages deployment, or production database migration was configured by this code change.
