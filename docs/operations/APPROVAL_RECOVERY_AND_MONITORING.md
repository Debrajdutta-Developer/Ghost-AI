# Approval recovery and monitoring runbook

## Scope

This runbook covers the human-approval PostgreSQL store, its hash-chained audit log, the external audit-chain anchor, and recovery validation. It does not authorize cybersecurity actions and does not replace the institution's incident-response procedures.

## Recovery objectives

Production values must be explicitly approved before deployment. Do not invent them from CI timings.

| Control | Required production decision |
|---|---|
| RPO | Set by the database owner; document the maximum acceptable loss of approval/audit data |
| RTO | Set by the database owner; document the maximum acceptable restoration time |
| Backup retention | Define retention periods and legal/operational hold requirements |
| Off-site copies | At least one independently accessible backup location |
| Encryption | Encryption at rest and in transit, with documented key ownership/rotation |
| Restore testing | Scheduled restore drill plus verification of schema, privileges and audit-chain integrity |
| PITR | If the production PostgreSQL service supports PITR, test recovery to a known timestamp |
| Anchor retention | External anchor must outlive the database backup window needed for audit investigations |

A successful CI backup/restore test is evidence of SQL portability and logical recovery only. It does not establish production RPO/RTO, PITR, off-site durability or retention compliance.

## Backup procedure

1. Create an encrypted PostgreSQL backup using the production database platform's supported backup mechanism.
2. Keep the backup outside the primary failure domain.
3. Record backup creation time, database/schema version and backup identifier in the operational system.
4. Never place database credentials or backup encryption keys in the repository or CI logs.
5. Verify that the backup can be restored into an isolated environment before treating the backup as usable.

## Restore verification

After restoring into an isolated database:

1. Run `npm run db:preflight:approval` using the restricted runtime identity.
2. Confirm both approval tables exist.
3. Confirm the runtime identity has:
   - requests: SELECT/INSERT/UPDATE;
   - audit: SELECT/INSERT;
   - no runtime DELETE on requests;
   - no runtime UPDATE/DELETE/TRUNCATE on audit.
4. Confirm the complete audit chain verifies from GENESIS to the current head.
5. Run the PostgreSQL integration test suite against the restored database.
6. Compare the restored audit-chain head with the expected backup/checkpoint head when one was recorded.
7. Only after these checks should the restored database be considered a candidate for service recovery.

The restore test must not point production traffic at the recovery database until identity, secrets, network controls and ownership have been independently reviewed.

## PITR validation

If PITR is enabled in production, perform a scheduled isolated drill:

1. Record a known audit-chain head at time T.
2. Create or otherwise identify a later database state.
3. Restore to a timestamp between the two states.
4. Verify that the recovered chain ends at the expected sequence/head for that recovery point.
5. Verify that the application remains fail-closed when required tables, privileges or audit integrity are missing.
6. Record measured recovery time and any data loss against the approved RTO/RPO.

Do not treat a PITR restore as valid merely because PostgreSQL starts. The approval state machine and audit chain are the security-critical recovery invariants.

## External anchor monitoring

The anchor service is an independent durability control, not a source of truth for the live database.

Alert on:

- anchor publication failure (consume the script's structured `audit_anchor_failure` JSON event);
- non-2xx response;
- malformed or oversized acknowledgement;
- acknowledgement sequence/head/predecessor mismatch;
- acknowledgement timestamp missing or invalid;
- repeated anchor attempts for a conflicting sequence;
- anchor lag beyond the approved maximum;
- loss of access to the anchor endpoint;
- receipt verification failure;
- any reported immutable-retention or integrity violation.

The remote anchor service must enforce monotonic sequence progression, verify the submitted `previousSequence`/`previousHeadHash` against its latest accepted anchor, and reject a conflicting hash at an already anchored sequence. PostgreSQL sequence values can legitimately contain gaps after rolled-back transactions; continuity means the prior persisted audit event, not necessarily `currentSequence - 1`. The client sends the verified predecessor together with each head so the remote service has an explicit continuity boundary. The CLI emits a bounded, secret-free failure code and timestamp on stderr for log-based alerting; it never emits tokens, URLs, response bodies or raw exception messages. A receipt ID and echoed fields alone are not cryptographic proof of provider identity or immutable retention. The anchoring CLI now requires an Ed25519 receipt signature and verifies it against an independently pinned public key and exact key ID (`GHOST_APPROVAL_ANCHOR_RECEIPT_PUBLIC_KEY` and `GHOST_APPROVAL_ANCHOR_RECEIPT_KEY_ID`). The signature covers the protocol version, sequence, head hash, predecessor sequence/hash, receipt ID and canonical UTC timestamp. The remote provider must sign exactly this canonical payload; key distribution and rotation must occur out-of-band. A valid signature proves possession of the pinned signing key, not immutable retention or provider operational trustworthiness. Production must independently verify provider authentication, signing-key custody, receipt authenticity and retention guarantees. No real anchor provider or signing key is configured by this repository. A repeated identical sequence/head must be handled idempotently using the supplied idempotency key. The GHOST AI client intentionally does not pretend to provide WORM storage itself.

## Audit-chain monitoring

Alert immediately when:

- persisted-chain verification fails;
- sequence ordering is not strictly increasing;
- an event's previous hash does not match the trusted predecessor;
- an event hash does not recompute;
- an approval transition succeeds without its audit event;
- an audit insertion unexpectedly fails during a transaction.

A chain-verification failure is a security incident signal. Do not repair the chain by editing or deleting rows. Preserve the affected database and logs and follow the authorized incident-response process.

## Identity and privilege monitoring

Monitor for:

- changes to the migration/owner role;
- changes to the NOLOGIN runtime role membership;
- grants/revokes on approval tables or sequences;
- creation of unexpected login roles;
- privileged DDL against approval tables;
- attempts to bypass append-only triggers;
- unexpected changes to database TLS configuration.

The runtime role must remain separate from the schema owner/migration identity.

## Operational separation

The following must remain separate:

- application runtime credentials;
- migration/owner credentials;
- backup/recovery credentials;
- external anchor credentials;
- reviewer identity.

Do not put any of these secrets in frontend configuration, client bundles, repository files or public documentation.

## Incident response boundary

This subsystem only records and gates approvals. It does not execute cybersecurity commands. A production incident involving approval or audit integrity should first preserve evidence and disable affected privileged workflows through the institution's approved control plane. Do not bypass the approval layer to restore convenience.

## Pre-production acceptance checklist

- [ ] Production RPO approved and documented.
- [ ] Production RTO approved and documented.
- [ ] Backup retention approved.
- [ ] Off-site backup location verified.
- [ ] Encryption and key ownership verified.
- [ ] Restore drill completed.
- [ ] PITR drill completed if PITR is enabled.
- [ ] Restricted runtime privileges verified.
- [ ] Audit chain verified after restore.
- [ ] External anchor monotonicity and immutable retention independently verified.
- [ ] Anchor failure alerts tested.
- [ ] Privilege/DDL monitoring enabled.
- [ ] Independent security review completed.
- [ ] No production credentials committed to the repository.


## Backup artifact integrity (CI evidence)

The disposable PostgreSQL CI job performs these checks before restore:

1. The custom-format dump exists and is non-empty.
2. PostgreSQL 16 `pg_restore --list` can parse the archive table of contents.
3. A SHA-256 checksum is recorded for the exact dump artifact.
4. The checksum is re-verified immediately before restore.
5. Restore runs with `--exit-on-error` into a newly created empty database.
6. The restricted runtime-role preflight and repository integration tests run against the restored database.

These checks detect missing, unreadable or changed backup artifacts within the CI job. The checksum is not an independent signature or off-site backup, and the job does not test production encryption, retention, WAL archiving, PITR, RPO or RTO.

## Independent security review checklist

A reviewer who did not implement this subsystem should record evidence, findings, severity, owner and disposition for each item.

### Identity and authorization
- [ ] Verify issuer, audience, tenant, subject, scopes, token lifetime and fail-closed behavior against a test IdP.
- [ ] Verify reviewer/requester separation and tenant isolation.
- [ ] Verify revocation and IdP/audit-service outage behavior.
- [ ] Confirm no client-controlled field can grant a security scope.

### Approval state machine
- [ ] Verify expiry, one-time consumption, replay rejection and exact payload-hash binding.
- [ ] Verify concurrent decisions cannot both succeed.
- [ ] Verify requester cannot approve their own request.
- [ ] Verify consume returns a decision only and does not execute a tool or command.

### Database and audit integrity
- [ ] Re-run migrations from an empty database using a separate migration identity.
- [ ] Inspect effective table, sequence, schema and role-membership privileges.
- [ ] Verify append-only enforcement including UPDATE, DELETE, TRUNCATE and ownership-level bypass paths.
- [ ] Independently recompute the full audit hash chain and compare the trusted head.
- [ ] Verify backup archive parsing, checksum validation, clean restore and post-restore least-privilege preflight.

### External anchor
- [ ] Verify Ed25519 receipt signature using a public key obtained out-of-band.
- [ ] Verify key ID pinning, rotation/revocation process and canonical payload interoperability with the actual provider.
- [ ] Verify remote monotonic sequence enforcement, idempotency and conflicting-history rejection.
- [ ] Verify retention, independent durability and evidence export directly with the provider; a valid signature alone does not prove WORM retention.

### Operations and recovery
- [ ] Approve production RPO, RTO, retention and restore ownership.
- [ ] Perform an isolated production-like restore drill.
- [ ] If PITR is enabled, restore to a documented timestamp and compare the expected chain head.
- [ ] Verify backup encryption, off-site access, key separation and restore-key availability.
- [ ] Test alerts for chain mismatch, anchor lag/failure, receipt verification failure and privilege/DDL changes.
- [ ] Confirm incident evidence preservation and rollback procedures.

### Review outcome
- [ ] No unresolved critical/high findings.
- [ ] All accepted residual risks have a named owner and expiry/review date.
- [ ] Reviewer sign-off and evidence references are stored in the approved internal system, not public repository metadata.

This checklist is a review template, not evidence that the controls have already been independently tested or certified.
