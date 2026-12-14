# Independent security review packet

## Purpose

This packet helps an independent reviewer assess the current GHOST AI approval, identity-gating and audit foundations. It is a review aid, not a certification, penetration-test report, compliance attestation or authorization to operate.

The reviewer should use a fresh checkout of the commit under review, inspect implementation and tests directly, and record findings with severity, evidence, owner and retest status.

## Review boundary

Included:
- server-side institutional identity introspection and fail-closed authorization;
- approval request state machine, separation of duties and one-time consumption;
- PostgreSQL persistence, migration privileges and append-only audit controls;
- hash-chain verification and signed external-anchor receipt protocol;
- CI integration, logical backup/restore checks and operational recovery documentation.

Explicitly excluded / not implemented:
- production identity-provider tenant, issuer, audience, reviewer assignment or credentials;
- production PostgreSQL instance, migration, runtime credentials or network configuration;
- real external anchor provider, pinned production signing key, WORM retention or provider assurance;
- production backups, off-site copies, PITR, encryption-key custody, RPO/RTO certification or recovery drill;
- privileged cybersecurity execution tools or autonomous security actions;
- independent penetration test, code audit, legal/compliance assessment or certification.

No institutional identity, personnel, domain, tenant identifier, credentials or confidential mandate details belong in this public review packet.

## Evidence map

Review these files at the exact commit being assessed:

| Area | Primary evidence |
|---|---|
| Restricted cybersecurity access architecture | `docs/architecture/ADAPTIVE_PERSONA_AND_CYBERSECURITY_ACCESS.md` |
| Identity and server configuration | `src/lib/security/institutional-auth.ts`, `src/lib/config/server-config.ts` |
| Approval state machine and API contract | `docs/architecture/HUMAN_APPROVAL_AND_DURABLE_AUDIT.md`, `src/lib/security/human-approval.ts`, `src/lib/security/approval-router.ts` |
| PostgreSQL repository and migration | `src/lib/security/postgres-approval-repository.ts`, `docs/migrations/001_human_approval.sql` |
| Database preflight | `scripts/verify-approval-db.ts` |
| External anchor protocol and receipt verification | `src/lib/security/audit-anchor.ts`, `scripts/anchor-approval-audit.ts` |
| Anchor monitoring and tests | `src/lib/security/audit-anchor-monitor.ts`, `src/lib/security/audit-anchor.test.ts` |
| CI integration and backup/restore | `.github/workflows/ci.yml`, `src/lib/security/postgres-approval-repository.integration.test.ts` |
| Recovery and monitoring procedures | `docs/operations/APPROVAL_RECOVERY_AND_MONITORING.md` |
| Exact-commit reviewer reproduction steps | `docs/security/REVIEWER_REPRODUCTION_GUIDE.md` |

## Verified CI evidence

Latest fully successful CI run before this packet was prepared:

- Run: [GHOST AI CI #329](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/46573276657)
- Commit: `bd634388401be81e9a536a4ede61fd776fa6d438`
- Result: all three jobs succeeded.
- Validation job: TypeScript validation, unit/API tests and production build passed.
- Python job: test suite, local student training/evaluation, manifest generation and candidate pipeline passed.
- PostgreSQL job: ephemeral PostgreSQL 16 setup, restricted runtime-role preflight, live repository integration, custom-format backup verification, restore into a clean database, and post-restore restricted-role checks passed.

This is CI evidence only. It does not establish production readiness, external provider trust, production disaster recovery or security certification. The review-packet commit itself must receive its own CI run before being treated as validated.

## Reviewer checklist

### 1. Identity and authorization
- [ ] Confirm every restricted route performs server-side introspection on each request.
- [ ] Verify issuer, audience, active status, subject, tenant, expiry and required scopes are validated.
- [ ] Verify all malformed responses, timeouts, IdP errors, missing configuration and audit failures deny access.
- [ ] Verify tenant isolation and reviewer scope assignment cannot be self-selected by a caller.
- [ ] Verify no frontend flag or client-provided role can grant restricted access.
- [ ] Verify logs contain no bearer tokens or sensitive identity-provider responses.

### 2. Approval state machine
- [ ] Verify requester/reviewer separation and same-tenant checks.
- [ ] Verify expiry, stale-version handling, replay prevention and one-time consumption.
- [ ] Verify action and canonical payload hash are bound exactly to the approval.
- [ ] Verify every state transition and audit append are atomic.
- [ ] Verify consumption returns `execution: not_performed` and invokes no tool or command.

### 3. PostgreSQL and audit integrity
- [ ] Apply migration in a disposable environment using a separate migration identity.
- [ ] Confirm runtime role is not an owner and cannot perform DDL or forbidden DELETE/UPDATE/TRUNCATE operations.
- [ ] Inspect grants on tables and sequences, triggers and role membership.
- [ ] Test concurrent transitions, transaction rollback and audit insertion failure.
- [ ] Verify chain recomputation detects mutation, deletion, reordering and broken predecessor links.
- [ ] Assess superuser/owner bypass risks and independent monitoring for privileged DDL.

### 4. External anchor
- [ ] Verify the remote service authenticates the client and enforces monotonic sequence/predecessor continuity.
- [ ] Verify same-sequence conflicting hashes are rejected and identical retries are idempotent.
- [ ] Independently verify Ed25519 receipt signature, canonical payload and pinned key ID.
- [ ] Review signing-key custody, rotation, revocation and out-of-band key distribution.
- [ ] Verify retention, immutability, independent administration, access logging and retrieval.
- [ ] Test anchor outage, malformed receipt, tampered receipt, lag and alert delivery.
- [ ] Do not treat a valid signature as proof of WORM retention or provider trustworthiness.

### 5. Recovery and operations
- [ ] Set and approve production RPO/RTO and retention values.
- [ ] Verify encrypted off-site backup and separate recovery credentials.
- [ ] Perform an isolated production-like restore drill and verify the restored audit head.
- [ ] Perform PITR drill if the chosen provider supports it.
- [ ] Test monitoring for anchor failures, chain-integrity failures, privilege changes and DDL.
- [ ] Confirm incident procedures preserve evidence and prohibit manual chain rewriting.

### 6. Review outcome
- [ ] Record reviewed commit SHA and review date.
- [ ] Record scope, methods, tools and any exclusions.
- [ ] Record findings with severity, affected component, reproducible evidence and remediation.
- [ ] Record residual risks and explicit go/no-go decision.
- [ ] Obtain approval from the responsible security and infrastructure owners before production enablement.

## Required review record

Use a separate controlled report for reviewer identity and sensitive evidence. Do not add private identities, tenant names, endpoints, credentials, screenshots containing secrets or confidential mandate information to this public repository.

Suggested outcome values: `not_started`, `in_progress`, `findings_open`, `passed_with_residual_risks`, `rejected`. A passing result must name the exact commit and scope; it must not imply a broader certification.
