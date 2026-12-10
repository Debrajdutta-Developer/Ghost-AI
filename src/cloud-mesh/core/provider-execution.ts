import { assertCapabilityAuthorized, assertCapabilityInput } from './capability-registry';
import type {
  CapabilityDescriptor,
  IdempotencyClaim,
  ProviderGrant,
} from './types';
import type { IdempotencyLedger } from './idempotency-ledger';

export interface ProviderExecutionAdapter {
  readonly providerId: CapabilityDescriptor['providerId'];
  execute(input: unknown, context: { userId: string; idempotencyKey: string }): Promise<unknown>;
  verify(result: unknown, context: { userId: string }): Promise<boolean>;
}

export interface ProviderExecutionAudit {
  record(event: {
    userId: string;
    providerId: CapabilityDescriptor['providerId'];
    capabilityId: string;
    idempotencyKey: string;
    phase: 'started' | 'succeeded' | 'failed';
    outcomeCode?: string;
  }): Promise<void>;
}

export interface ExecuteCapabilityInput {
  userId: string;
  capability: CapabilityDescriptor;
  grants: readonly ProviderGrant[];
  approvalGranted: boolean;
  payload: unknown;
  idempotency: IdempotencyClaim;
  adapter: ProviderExecutionAdapter;
  ledger: IdempotencyLedger;
  audit: ProviderExecutionAudit;
  now?: string;
}

export type ExecuteCapabilityResult =
  | { status: 'succeeded'; result: unknown; replayed: boolean }
  | { status: 'blocked'; code: string }
  | { status: 'pending'; code: 'audit_recording_failed' };

function safeFailureCode(error: unknown): string {
  if (error instanceof Error && /timeout/i.test(error.message)) return 'provider_timeout';
  return 'provider_execution_failed';
}

/**
 * Shared execution boundary. Provider adapters remain responsible for bounded
 * network calls and provider-native idempotency. This runner never receives or
 * returns credential material.
 */
export async function executeCapability(input: ExecuteCapabilityInput): Promise<ExecuteCapabilityResult> {
  const { userId, capability, grants, approvalGranted, payload, idempotency, adapter, ledger, audit } = input;

  if (!userId.trim() || idempotency.userId !== userId ||
      idempotency.providerId !== capability.providerId ||
      idempotency.capabilityId !== capability.id ||
      !idempotency.key.trim() || !idempotency.requestHash.trim()) {
    return { status: 'blocked', code: 'invalid_execution_identity' };
  }
  if (adapter.providerId !== capability.providerId) {
    return { status: 'blocked', code: 'provider_adapter_mismatch' };
  }

  try {
    assertCapabilityInput(capability, payload);
    assertCapabilityAuthorized({ userId, capability, grants, approvalGranted, now: input.now });
  } catch {
    return { status: 'blocked', code: 'capability_not_authorized' };
  }

  let claim: Awaited<ReturnType<IdempotencyLedger['claim']>>;
  try {
    claim = await ledger.claim(idempotency, input.now);
  } catch {
    return { status: 'blocked', code: 'idempotency_unavailable' };
  }
  if (claim.outcome === 'completed') {
    return { status: 'succeeded', result: claim.record.result, replayed: true };
  }
  if (claim.outcome !== 'claimed') {
    return {
      status: 'blocked',
      code: claim.outcome === 'conflict' ? 'idempotency_conflict'
        : claim.outcome === 'in_progress' ? 'execution_already_in_progress'
          : 'idempotency_key_previously_failed',
    };
  }

  try {
    await audit.record({
      userId, providerId: capability.providerId, capabilityId: capability.id,
      idempotencyKey: idempotency.key, phase: 'started',
    });
  } catch {
    await ledger.fail(idempotency, 'audit_recording_failed', input.now).catch(() => undefined);
    return { status: 'blocked', code: 'audit_recording_failed' };
  }

  let result: unknown;
  try {
    result = await adapter.execute(payload, { userId, idempotencyKey: idempotency.key });
    const verified = await adapter.verify(result, { userId });
    if (!verified) throw new Error('Provider verification failed.');
  } catch (error) {
    const code = error instanceof Error && error.message === 'Provider verification failed.'
      ? 'provider_verification_failed' : safeFailureCode(error);
    await ledger.fail(idempotency, code, input.now);
    await audit.record({
      userId, providerId: capability.providerId, capabilityId: capability.id,
      idempotencyKey: idempotency.key, phase: 'failed', outcomeCode: code,
    }).catch(() => undefined);
    return { status: 'blocked', code };
  }

  try {
    await audit.record({
      userId, providerId: capability.providerId, capabilityId: capability.id,
      idempotencyKey: idempotency.key, phase: 'succeeded',
    });
  } catch {
    // Keep the claim in progress: retrying the operation could duplicate a
    // provider-side write. Reconciliation must inspect the provider first.
    return { status: 'pending', code: 'audit_recording_failed' };
  }

  try {
    await ledger.complete(idempotency, result, input.now);
  } catch {
    // The provider action and audit are already confirmed. Leave the claim
    // locked for reconciliation instead of risking a duplicate execution.
    return { status: 'pending', code: 'audit_recording_failed' };
  }
  return { status: 'succeeded', result, replayed: false };
}
