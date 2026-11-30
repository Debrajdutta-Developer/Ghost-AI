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

A production repository is NOT implemented by this change. The included in-memory adapter is test-only and loses all state on restart. Before production use, implement `ApprovalRepository` on a transactional database:
1. Store approval requests with a unique ID, tenant, version, status, expiry and payload hash.
2. Store audit events in a separate append-only table with unique event ID and sequence.
3. In one transaction, lock or compare-and-swap the request version, apply the state transition, and append the hash-chained audit event.
4. Deny database roles UPDATE/DELETE on audit rows; use separate restricted retention/archival administration.
5. Periodically anchor the audit-chain head hash to an independently controlled immutable/WORM destination.
6. Configure backups, retention, access monitoring, alerting, clock synchronization and recovery tests.
7. Keep raw credentials and full sensitive payloads out of audit events. Store only hashes and minimal pseudonymous identifiers.

## Integration boundary

This is a reusable policy foundation, not a connected privileged action runner. No approval HTTP endpoints, cybersecurity execution tools, or production database adapter are enabled. A future tool must re-introspect the caller, enforce per-tool scopes, call `consume` immediately before the action, and ensure the action itself is transactionally/idempotently coupled to approval consumption. Approval consumption alone does not execute or authorize an arbitrary command.

The identity provider must issue the reviewer scope only to designated reviewers. The current identity adapter carries introspected scopes into a server-created principal; actual reviewer assignment and provider-side scope policy still require external configuration and security review.
