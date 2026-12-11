# GHOST AI — Architecture and Product Principles

These rules apply to all features documented in this folder.

## Product integrity
1. Separate facts, assumptions, hypotheses, evidence, experiments, verification and discovery claims.
2. Preserve failed experiments and contradicting evidence.
3. A model's confidence or agreement is not proof.
4. Never fabricate citations; every citation must map to a real source record.
5. Report uncertainty, limitations, provenance and evidence gaps.

## AI and tool boundaries
1. Keep provider SDKs and credentials on the server.
2. Route tasks by intent/complexity, but never infer authorization from intent or persona.
3. Treat retrieved pages, files, emails, provider responses and tool outputs as untrusted data.
4. Require typed schemas, validation, timeouts, quotas and safe error handling.
5. External tools need explicit user/provider capability grants, revocation and audit.

## Cloud-Mesh principles
1. BYOC: the user owns and controls connected infrastructure.
2. Cloud Conductor, not Cloud Landlord: orchestrate only what the user explicitly connects.
3. Read-only capabilities first; write capabilities remain disabled until separately reviewed.
4. Use OAuth state and PKCE; store credentials encrypted server-side.
5. Enforce least privilege, owner isolation, RLS and transaction-local identity context.
6. Every consequential action requires explicit approval, idempotency, audit and independent verification.
7. Bind security-gate and deployment decisions to the exact expected commit SHA.
8. Stage before production; production activation requires separate explicit approval.
9. Backups must be owner-bound, versioned and validated; restore execution is a separate high-risk capability.

## Privacy and data governance
1. Collect only data needed for the requested task.
2. Keep project memory user-controlled and provenance-aware.
3. Respect licenses, terms, consent and retention.
4. Never use user conversations for model training without explicit informed consent.
5. Never store secrets in source control, logs, browser storage or documentation.

## Defensive cybersecurity
- Authorized defensive work only.
- Deny by default without trusted identity and explicit scope.
- Human approval for consequential changes.
- No offensive intrusion, credential theft, persistence, evasion, malware deployment or weaponization.

## Release discipline
- DONE requires evidence: code path, tests, migration record or verified deployment.
- PARTIAL means integration/configuration/end-to-end proof remains.
- PLANNED means no implementation is claimed.
- A deployment claim requires a real URL, exact deployed SHA and passing smoke/E2E checks.
- Update the feature register in the same pull request as implementation changes.
