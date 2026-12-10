# Cloud-Mesh Provider Execution Boundary

**Status:** Shared execution boundary implemented as a tested core primitive. It is not yet connected to live provider adapters or enabled by the Worker API.

## Execution sequence

1. Bind the authenticated owner, provider, capability, idempotency key and request hash.
2. Validate the capability input.
3. Confirm the owner's provider grant, expiry, exact required scopes and any required human approval.
4. Atomically claim the idempotency key. A different request hash is a conflict; an in-progress or failed claim is not executed again; a completed claim replays its stored result.
5. Persist a minimal `started` audit event before contacting the provider.
6. Execute through the adapter, then independently verify the result.
7. Persist a minimal success/failure audit event and complete the idempotency record.

## Safety properties

- The runner never accepts or returns credentials. Adapters must retrieve credentials server-side from the encrypted vault.
- Write operations always require explicit approval, regardless of the capability's configured risk tier.
- Adapter/provider mismatch, missing scope, expired grant, invalid input and identity mismatch fail before provider execution.
- Audit records contain owner, provider, capability, idempotency key, phase and outcome code only. Never place tokens, request bodies, response bodies or AI prompts in audit metadata.
- Adapter implementations must use provider-native idempotency where available, bounded timeouts, response-size limits and sanitized errors.
- A completed operation is replayed from the ledger. An in-progress operation is not automatically retried.
- If the provider action succeeds but final audit/ledger persistence fails, the result remains pending and the idempotency claim stays locked for reconciliation. This deliberately prefers manual reconciliation over a duplicate provider write.

## Interfaces

- `ProviderExecutionAdapter.execute` performs one provider operation.
- `ProviderExecutionAdapter.verify` independently checks the postcondition.
- `ProviderExecutionAudit.record` persists the minimal audit event. `PostgresProviderExecutionAudit` is the durable RLS-scoped implementation.
- `IdempotencyLedger` must be a transactional durable implementation in production. The in-memory ledger is test/development only.

## Not yet complete

- The Worker routes do not invoke this runner.
- Cloudflare Pages and Neon Management read-only adapters are implemented with bounded requests and sanitized response fields; they are not yet wired into Worker capability routes. No write-capable Cloudflare/Neon adapter is enabled.
- Provider quota observation and explicit cross-provider data-transfer consent are not wired into Worker execution.
- Durable owner-scoped PostgreSQL audit persistence is implemented in migration 007. Durable reconciliation and provider-native idempotency are still pending.
- No live provider operation or Cloudflare Worker deployment has been performed. Neon production schema migrations 001–009 have been applied after a pre-migration backup branch was created and the same migrations were validated on the isolated test branch.

## Tests

`src/cloud-mesh/core/provider-execution.test.ts` covers authorization-before-execution, scope checks, write approval, verification failure, completed replay, and protection against duplicate execution after persistence failure.


## Durable audit implementation

Migration `007_execution_audit_events.sql` adds an owner-scoped, RLS-enforced audit table. The repository records only owner, provider, capability, idempotency key, phase, outcome code and timestamp. It deliberately excludes payloads, prompts, provider responses and credentials. The CI PostgreSQL integration test verifies inserts and cross-owner invisibility.
