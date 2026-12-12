# Cloud-Mesh Deployment Readiness Runbook

**Status:** staging Worker deployment and readiness probe verified on 2026-12-12. Live GitHub/Google OAuth account round trips and frontend-host environment configuration remain owner-controlled gates.
**Last verified:** 2026-12-12 (Worker staging deploy and frontend code CI; live provider-account E2E remains pending)
**Target repository:** `Debrajdutta-Developer/Ghost-AI`

This runbook deliberately separates code readiness from live activation. Do not deploy provider-write capabilities until the read-only and recovery gates below pass.

## Verified infrastructure state

- Neon project `Ghost-AI`, production branch `main`, database `ghost_ai`.
- Production migrations 001–009 are recorded in [PRODUCTION_MIGRATION_RECORD.md](PRODUCTION_MIGRATION_RECORD.md).
- A pre-migration branch named `pre-cloud-mesh-migrations-2026-12-10` exists.
- A non-production branch named `cloud-mesh-auth-poc` exists.
- Dedicated staging Worker `ghost-ai-cloud-mesh-staging` is deployed at `https://ghost-ai-cloud-mesh-staging.debrajdutta200de.workers.dev`; the latest verified `/readyz` response reported `ready` with Hyperdrive, Neon Auth, origin allowlist and provider execution configured. The unrelated Worker `private-chat-companion-by-debrajdutta` must remain untouched.
- The dedicated staging Worker is deployed; no production Cloud-Mesh Worker or Pages deployment has been performed.

## Remaining owner actions (secrets stay in dashboards)

The staging Hyperdrive binding, dedicated Worker, Neon Auth issuer/JWKS, origin allowlist, active vault key, GitHub OAuth client secret and Google OAuth client secret are configured. The staging readiness probe returned `ready` on 2026-12-12. The active Render staging frontend is deployed with its public Neon Auth and Worker API URLs. Do not recreate these resources or point them at Neon production.

1. Open the staging frontend and sign in to Neon Auth using an account you control.
2. Connect GitHub and complete the consent screen. Verify the callback returns to the staging frontend and the profile-only read check succeeds.
3. Connect Google Drive and complete the consent screen. Verify the callback returns to the staging frontend and the app-created backup inventory read check succeeds.
4. Connect a least-privilege Cloudflare Pages Read token and a Neon API key through Settings. Run each read-only check and verify the result is sanitized.
5. Test refresh/disconnect, confirm that no credentials appear in responses or browser storage, and revoke the original Cloudflare/Neon API keys in their provider dashboards after testing if they are no longer needed.
6. Configure the GitHub App and webhook for the separate security-gate workflow only if that feature is being tested. Keep webhook signing material and private key server-side.
7. Keep production deployment behind a separate explicit approval.

## Reproducible staging Worker deployment

The staging Worker is a separate deployment target. Use the dedicated config added at
`src/cloud-mesh/worker/wrangler.staging.toml`; do not use the local-development
config or the production Render/Neon settings.

From the repository root, after installing dependencies:

```bash
npx wrangler deploy --config src/cloud-mesh/worker/wrangler.staging.toml
```

The config binds only the dedicated staging Hyperdrive ID and staging Neon Auth URLs.
The vault key version and key remain secret bindings and are not stored in this file.
After deployment, request `/readyz` and verify that the deployed source reports the
same checks as the reviewed branch. A 503 containing
`provider_execution_and_verification_not_implemented` means the older Worker bundle
is still deployed; do not remove that guard or manually force readiness to 200.
Each push to the reviewed feature branch that changes `src/cloud-mesh/**` triggers the staging deployment workflow. After the latest deployment, verify `/healthz` and `/readyz`, then test authenticated read-only capabilities for GitHub profile, Google Drive backup inventory, Cloudflare Pages and Neon projects/branches. Do not merge the PR or deploy production as part of this staging step.

## Staging verification sequence

- [x] Worker starts and its health endpoint reports service readiness without exposing secrets or connection details.
- [x] Active vault key is configured as a Worker secret and readiness verifies its 32-byte decoded key material; never paste it into chat or commit it.
- [x] `/readyz` confirms the Hyperdrive database probe, Neon Auth URLs, exact origin allowlist, and active vault key binding before returning 200.
- [x] Database connectivity works through Hyperdrive to the **staging** Neon branch.
- [ ] Authenticated owner context is transaction-local; test two different owners and prove that neither can read the other's rows.
- [ ] Missing owner context returns no owner data.
- [ ] GitHub OAuth: state is one-time, PKCE is enforced, callback host/path is exact, disconnect revokes the local grant.
- [ ] Google OAuth: state is one-time, PKCE is enforced, callback host/path is exact, disconnect revokes the local grant.
- [ ] Vault encryption/decryption round-trip passes using a staging-only key; key rotation and invalid-ciphertext handling are tested.
- [ ] Security-gate webhook rejects invalid signatures, replayed events, wrong repository/workflow, and mismatched commit SHA.
- [ ] Only an independently verified successful workflow run for the exact expected SHA can pass the gate.
- [ ] Authenticated `POST /api/v1/providers/execute` is tested with `github.user.profile.read@1`, `google-drive.backups.list@1`, `cloudflare.pages.projects.list@1`, `neon.projects.list@1`, and `neon.branches.list@1`; verify owner-bound grants, exact OAuth scopes, encrypted credential resolution, idempotency replay/conflict, audit persistence, and provider verification.
- [ ] Provider adapters are read-only and enforce capability scopes.
- [ ] Drive backup export excludes credentials, OAuth state, grants, and idempotency secrets; owner binding and schema validation reject tampering.
- [ ] Restore validation is tested as validation only. It must not write to the database.
- [ ] Audit records are durable, owner-scoped, and redact credentials and tokens.
- [ ] Rate limits, timeout behavior, error sanitization, and rollback/reconciliation tests pass.

## Production activation gates

Production activation is a separate change and must not happen automatically after staging succeeds.

- Obtain an explicit production change approval.
- Create a production Hyperdrive binding to Neon `main` only after staging passes.
- Use distinct production OAuth applications, GitHub App credentials, webhook secret, and vault encryption key.
- Confirm least-privilege database grants and RLS with the production runtime role.
- Deploy a read-only production build first and verify health, audit, and owner isolation.
- Keep all provider write capabilities disabled until idempotency, audit, rollback, and reconciliation tests have passed.
- Record deployment SHA, migration state, secret rotation owner, rollback procedure, and test evidence.

## Current blockers

| Blocker | Why it cannot be completed from repository access alone |
|---|---|
| Neon connection for Hyperdrive | Staging Hyperdrive is configured and readiness verified; production remains separate. |
| Cloudflare Worker/Hyperdrive binding | Staging Worker and Hyperdrive are deployed/configured; production remains disabled. |
| GitHub and Google OAuth | Client IDs/secrets and callback routes are configured; owner-controlled consent and real-account round trips remain. |
| GitHub App and webhook | Requires app installation, private key, webhook secret, and repository permissions. |
| Vault key | Active staging vault key is configured and readiness verified; rotation remains an owner-controlled secret operation. |
| Frontend hosting configuration | Active staging Render frontend is deployed with `VITE_NEON_AUTH_URL` and `VITE_CLOUD_MESH_API_BASE_URL`; owner sign-in and provider consent remain. |
| End-to-end validation | Requires the staging services and OAuth applications to exist. |

## Safety rules

- Never paste API keys, OAuth secrets, private keys, database URLs, or vault keys into chat or commit them.
- Never use the production Neon branch for staging tests.
- Never modify the unrelated Cloudflare Worker.
- Never enable provider writes before the production activation gates are approved.
- Do not describe the service as deployed until a deployed Worker URL and passing end-to-end evidence exist.


## Frontend provider connection UI

The Settings panel includes a Neon Auth sign-in/create-account form, GitHub/Google Drive OAuth controls, and Cloudflare/Neon connection controls. It uses the official `@neon/auth` browser SDK and requests a bearer token for Worker API calls. API credentials are read from the form at submit time, the form is cleared before the network request, and secrets are not written to local storage, React state, URLs, logs, or model context. GitHub OAuth requests only `read:user`; Google Drive requests only `drive.file` and the app lists only owner-tagged Ghost AI backups. OAuth callbacks return to the configured frontend origin.

Configure these **public URLs only** in the frontend hosting environment before building the frontend:

- `VITE_NEON_AUTH_URL` — the exact Managed Auth URL for the same staging Neon branch whose issuer and JWKS are configured on the staging Worker.
- `VITE_CLOUD_MESH_API_BASE_URL` — the deployed staging Worker origin, without a trailing slash.

Also:
- Add the deployed frontend origin and local development origin to Neon Auth trusted domains.
- Set the exact frontend origin in the staging Worker `APP_ORIGIN` allowlist.
- Never put Neon server keys, Cloudflare tokens, Neon API keys, vault keys, or OAuth client secrets in `VITE_*` variables.
- The UI remains disabled when either public URL is missing. This is intentional fail-closed behavior.
- A newly created account must have an active authenticated session before provider controls appear. Neon Auth email-verification requirements are respected.
- The frontend does not deploy as part of the Cloud-Mesh Worker workflow; update the existing frontend host's environment and trigger its normal staging build separately.

## Read-only provider onboarding and execution

The Settings panel now has Neon Auth sign-in, GitHub/Google OAuth connect controls, Cloudflare/Neon API-token forms, refresh/disconnect actions, and a **Run read-only check** action for each connected provider. Do not send tokens to ChatGPT, commit them, or place them in URL parameters.

- [ ] GitHub: connect with the narrow `read:user` scope. The adapter reads only the connected user's profile; it does not list repositories or perform writes.
- [ ] Google Drive: connect with `drive.file`. The adapter lists only app-created Ghost AI backup files whose private app properties match the authenticated owner; it does not browse arbitrary Drive files or write.
- [ ] Cloudflare: submit the account ID and a token limited to Cloudflare Pages Read. The Worker verifies access with a bounded Pages project-list request before vault storage.
- [ ] Neon: submit a project-scoped API key where supported and organization ID when required. The Worker verifies access with a one-project inventory request before vault storage. Neon key permissions themselves may be broader than the application's read-only registry.
- [ ] Confirm API responses contain only provider/grant metadata and never the supplied credential.
- [ ] Use authenticated `GET /api/v1/providers` to retrieve owner-scoped connection metadata only; verify that no credential envelope or token is returned.
- [ ] Execute all five read capabilities with a valid owner session and verify sanitized results, exact OAuth scope enforcement, audit persistence, and idempotency replay behavior.
- [ ] Verify a second owner cannot use the first owner's grant or credential.
- [ ] Disconnect/revoke each test grant after verification. Local unlink of Cloudflare/Neon removes the vault credential but does not revoke the original API token; revoke that token separately in its provider dashboard.

A successful CI test validates the onboarding logic with mocked provider responses.
It does not prove a real provider account is connected; live E2E verification requires
an authorized owner to connect their own staging credentials through the application.
