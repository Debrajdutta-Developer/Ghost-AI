# MVP Acceptance Criteria

A demo is not complete until the workflow is repeatable, independently verified, and recorded.

## A. Identity and consent

- [ ] User can sign in and sign out.
- [ ] App session uses secure HttpOnly cookies and CSRF protection.
- [ ] GitHub resource authorization is distinct from GitHub sign-in.
- [ ] Google Drive authorization is distinct from app sign-in.
- [ ] Minimum scopes are displayed before consent.
- [ ] User can disconnect/revoke each provider independently.
- [ ] No raw token appears in browser storage, logs, database plaintext, Git, or model context.
- [ ] Token encryption key is not stored beside ciphertext.

## B. Goal planning

- [ ] Bengali and Banglish goals are accepted.
- [ ] The system returns a structured plan before write actions.
- [ ] Each external write action is shown for approval.
- [ ] Ambiguous goals request clarification rather than guessing.
- [ ] The model cannot invent a tool or provider capability.

## C. GitHub execution

- [ ] User explicitly selects an authorized repository.
- [ ] Writes target a new feature branch, not the default branch.
- [ ] Every task has a durable ID and idempotency key.
- [ ] Duplicate task/webhook does not create duplicate commits.
- [ ] Workflow run is verified through GitHub API.
- [ ] Repository, workflow, run ID, head SHA, and conclusion all match.
- [ ] Missing or mismatched result blocks deployment.

## D. Security Gate

- [ ] Gitleaks runs.
- [ ] Semgrep runs.
- [ ] OSV-Scanner runs.
- [ ] Unit tests run.
- [ ] Production build runs.
- [ ] Optional browser test status is explicit.
- [ ] Report distinguishes pass, fail, and not-run.
- [ ] Critical finding blocks deployment.
- [ ] Untrusted pull-request code never receives deployment secrets.
- [ ] Workflow permissions are least-privilege.
- [ ] Workflow and third-party actions are pinned/reviewed.

## E. Cloudflare deployment

- [ ] Deployment requires explicit user approval.
- [ ] Only the exact verified commit SHA is deployed.
- [ ] Deployment ID and URL are recorded.
- [ ] Live URL is checked after deployment.
- [ ] Rollback path is documented and tested.
- [ ] Provider quota/limit errors are surfaced clearly.

## F. Google Drive backup

- [ ] Backup archive excludes secrets and local environment files.
- [ ] Backup includes source, lockfile, and safe deployment metadata.
- [ ] Upload target is selected by the user.
- [ ] Uploaded file metadata and checksum are verified.
- [ ] Backup status is separate from deployment status.

## G. Audit and recovery

- [ ] Each task records actor, goal, plan, permissions, provider, timestamps, and outcome.
- [ ] Logs redact tokens and sensitive payloads.
- [ ] Retries are idempotent.
- [ ] Partial failure can resume safely.
- [ ] User can export task history and disconnect providers.
- [ ] No task is reported successful until external state is verified.

## Release decision

- **PASS:** all required checks above are satisfied.
- **BLOCKED:** any critical security, identity, authorization, commit-verification, deployment, or backup integrity check fails.
- **PARTIAL:** some non-critical capability is unavailable, but its state is explicitly shown. Partial is not full MVP acceptance.
