# Human approval and durable audit foundation

## Approval state machine

The server-side approval engine creates a versioned request bound to an action and SHA-256 hash of canonicalized payload data. A request records tenant, requester, justification, creation/expiry, policy version, reviewer, decision and consumption time.

Allowed transitions:
- pending -> approved or rejected by a distinct, verified reviewer in the same tenant with `ghost:approval:review`.
- pending -> expired when its deadline has passed.
- approved -> revoked by a verified reviewer in the same tenant.
- approved -> consumed once, by the original requester, only when action and payload hash match exactly.

Self-approval, cross-tenant review, untrusted/expired principals, missing reviewer scope, payload substitution, replay and stale-version updates are rejected. Every transition emits an audit event. Repository transitions must atomically compare the expected version, persist the state change, and append the audit event.

## Durable audit contract

Audit events include event ID, timestamp, request ID, tenant, actor, event type, request version, payload hash, previous-event hash and current-event hash. The chain detects modification, deletion, reordering and insertion when its trusted head hash is anchored outside the database.

A PostgreSQL repository adapter and migration are now implemented. The adapter uses transactions, row-level locking, optimistic version checks, a transaction-scoped advisory lock for global audit-chain ordering, and appends the event in the same transaction as each state transition. The included in-memory adapter remains test-only and loses all state on restart. Production use is still gated on provisioning a real database, applying the migration with a restricted owner role, configuring a least-privilege runtime role, and running integration/recovery tests. The adapter implements `verifyAuditChain()` for persisted event verification. Before production use:
1. Provision production PostgreSQL and separately controlled migration, runtime, backup/recovery and reviewer identities.
2. Apply the migration manually with the approved migration identity; run the read-only preflight with the least-privilege runtime identity.
3. Configure and independently verify the external anchor provider, monotonic predecessor enforcement, signing-key custody, pinned-key distribution/rotation and immutable retention.
4. Configure backups, off-site copies, encryption, retention, alerting, clock synchronization and approved recovery objectives.
5. Complete production restore and PITR drills where supported, and record measured RPO/RTO.
6. Keep raw credentials and full sensitive payloads out of audit events. Store only hashes and minimal pseudonymous identifiers.
7. Obtain an independent security review before enabling any production privileged workflow.

## PostgreSQL migration and configuration

- Apply the migration using `GHOST_APPROVAL_DATABASE_URL` with `npm run db:migrate:approval` from a restricted migration-role connection. The command is manual and never runs during server startup.
- Add `GHOST_APPROVAL_DATABASE_URL` only to server-side environment settings. The value is validated as a PostgreSQL URL and is never exposed to the browser.
- The adapter enforces TLS certificate verification, a small bounded pool, and a connection timeout.
- Pre-create `ghost_approval_runtime` as a NOLOGIN group role through controlled DBA role management. The migration revokes PUBLIC access and grants only request SELECT/INSERT/UPDATE plus audit SELECT/INSERT and sequence usage.
- The migration's row triggers reject audit UPDATE/DELETE and a statement trigger rejects TRUNCATE. Owners/superusers can still bypass or alter triggers; use separate owner/runtime identities and monitor privileged DDL.
- Server startup selects the PostgreSQL repository only when the server-side database URL is configured. Without it, approval HTTP routes fail closed with HTTP 503.
- The chain is serialized within this database, but a database administrator could rewrite the entire chain. The repository now includes an external HTTPS chain-head publisher and signed-receipt verifier. No external provider, signing key or production anchor has been configured; independent retention and provider controls remain to be verified.

## Integration boundary

This is a reusable policy foundation, not a connected privileged action runner. No cybersecurity execution tools are enabled. The approval HTTP API and optional PostgreSQL adapter are implemented, but remain fail-closed until persistent storage and external identity/audit controls are configured. A future tool must re-introspect the caller, enforce per-tool scopes, call `consume` immediately before the action, and ensure the action itself is transactionally/idempotently coupled to approval consumption. Approval consumption alone does not execute or authorize an arbitrary command.

The identity provider must issue the reviewer scope only to designated reviewers. The current identity adapter carries introspected scopes into a server-created principal; actual reviewer assignment and provider-side scope policy still require external configuration and security review.


## Server API integration (foundation)

The Express server mounts `/api/approvals`:
- `POST /api/approvals` creates a request after live server-side identity introspection with `ghost:cybersecurity:read`.
- `GET /api/approvals/:id` returns a request only to its original requester in the same tenant.
- `POST /api/approvals/:id/decision` requires a separately introspected `ghost:approval:review` scope and uses the engine's separation-of-duties checks.
- `POST /api/approvals/:id/revoke` requires the same reviewer scope.

The API refuses all operations with HTTP 503 when `GHOST_APPROVAL_DATABASE_URL` is absent. It does not silently fall back to volatile in-memory storage. When configured, server startup creates a bounded PostgreSQL pool with TLS certificate verification. The migration remains a separate manual operation; startup does not apply schema changes.

The approval-consumption HTTP endpoint re-authenticates the requester and performs a one-time state transition only. There is no privileged action runner. A successful approval or consumption does not execute an action. The database URL, migration, least-privilege roles, external chain-head anchor, and operational recovery controls still require provisioning and validation.


## One-time approval consumption API

`POST /api/approvals/:id/consume` accepts the action identifier and exact payload. The server re-authenticates the original requester, checks tenant and requester binding, expiry, approved state, and canonical payload hash, then atomically transitions the record to `consumed`. Concurrent or replayed consumption is rejected by the repository's version-checked transaction.

This endpoint only consumes the approval record and returns `execution: not_performed`. It does not invoke a tool, execute code, change infrastructure, or perform a cybersecurity operation. A future execution integration would need a separate allowlisted action registry, strict input schemas, isolated execution, explicit authorization, independent review, idempotency keys, and its own audit events.


## Approval database preflight

The repository now includes `npm run db:preflight:approval`, a read-only operational check for the approval database. It verifies the required schema exists, checks the runtime identity's request/audit table privileges, and verifies the complete persisted audit chain before reporting the database ready. It never changes schema or data. TLS certificate verification is required except for the explicitly opt-in loopback CI test database.

Run this before enabling approval HTTP routes against a provisioned database. A successful preflight is not a substitute for external anchor durability, backup retention, or disaster-recovery testing.

## PostgreSQL transaction and privilege test coverage

Repository tests exercise request/audit atomicity, stale-version rollback, mismatched event rejection before transaction start, rollback when audit insertion fails during creation, rollback when audit insertion fails after a state update, and persisted-chain tamper detection using deterministic database-client doubles. These tests do not replace a live PostgreSQL integration run.

The migration now blocks TRUNCATE through a statement-level trigger and applies least-privilege grants to a pre-provisioned NOLOGIN runtime group role. GitHub Actions runs a disposable PostgreSQL 16 integration test, restricted-role preflight, and logical backup/restore verification. These are CI-only checks: no production database has been provisioned or migrated, no real external anchor has been configured, and production recovery/PITR drills remain open.


## Live PostgreSQL CI integration

A dedicated GitHub Actions job starts an ephemeral PostgreSQL 16 service for each CI run. It provisions a NOLOGIN runtime group role and a separate login used by the integration test, applies the schema through the migration connection, then runs the repository against the restricted runtime login. The integration test checks actual request persistence, audit-chain verification, concurrent compare-and-swap transitions, and the absence of runtime UPDATE/DELETE/TRUNCATE privileges on audit rows and DELETE on request rows.

This disposable CI database is not a production database. It validates SQL and transaction behavior in PostgreSQL but does not replace production provisioning, external chain anchoring, backup/restore drills or independent security review.


The migration runner permits plaintext PostgreSQL only when all three conditions are true: `NODE_ENV=test`, `GHOST_APPROVAL_ALLOW_LOCAL_PLAINTEXT=true`, and the parsed database hostname is loopback (`localhost`, `127.0.0.1` or `::1`). Every other connection continues to require certificate-verified TLS. This exception exists solely for the ephemeral local PostgreSQL service in CI.


## External audit-chain anchoring

The repository includes a provider-neutral HTTPS anchor client and a manual command:

- Configure server-only `GHOST_APPROVAL_ANCHOR_URL` and `GHOST_APPROVAL_ANCHOR_TOKEN` together. The URL must be HTTPS and cannot contain embedded credentials or a fragment.
- Run `npm run db:anchor:approval-audit` from a trusted operational environment. The command reads only the latest sequence and event hash from PostgreSQL.
- Before publishing, the client verifies every persisted audit event in one ordered database read and refuses to anchor a broken hash chain. It then sends a minimal `ghost-approval-chain-head/v1` record containing sequence, SHA-256 head hash, timestamp and deterministic idempotency key. It sends no request body, user identifiers, tenant names, credentials or raw audit events.
- The remote service must durably retain the submitted head independently of the approval database and return JSON with `accepted: true`, the exact sequence and head hash, and a non-empty receipt ID. The client rejects redirects, non-2xx responses, oversized/malformed acknowledgements and mismatched heads.
- The client does not implement a remote WORM store. The external service must enforce monotonic sequence progression and reject a lower sequence or a conflicting hash at an already anchored sequence. Its immutable retention, access controls, independent administration, receipt durability and monitoring must be assessed separately. No external anchor endpoint or credential has been configured, and no real anchor has been published.

## Backup and restore validation

CI creates a PostgreSQL custom-format backup of its ephemeral integration database, restores it into a clean database, and reruns the integration suite through the restricted runtime role. This checks that the approval schema, append-only controls, grants, persisted requests and audit chain survive a logical backup/restore. It is not a production disaster-recovery drill and does not prove point-in-time recovery, off-site backup durability, encryption-at-rest, retention policy or recovery-time objectives.
