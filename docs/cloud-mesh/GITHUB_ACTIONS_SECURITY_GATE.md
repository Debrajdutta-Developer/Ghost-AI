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
