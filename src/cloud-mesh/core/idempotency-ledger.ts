import type { IdempotencyClaim, IdempotencyRecord } from './types';

export type IdempotencyClaimResult =
  | { outcome: 'claimed'; record: IdempotencyRecord }
  | { outcome: 'in_progress' | 'completed' | 'failed'; record: IdempotencyRecord }
  | { outcome: 'conflict'; record: IdempotencyRecord };

export interface IdempotencyLedger {
  claim(input: IdempotencyClaim, now?: string): Promise<IdempotencyClaimResult>;
  complete(input: IdempotencyClaim, result: unknown, now?: string): Promise<IdempotencyRecord>;
  fail(input: IdempotencyClaim, failureCode: string, now?: string): Promise<IdempotencyRecord>;
}

/**
 * Test/development adapter only. Production must use a transactional database
 * implementation with a unique constraint over user/provider/capability/key.
 */
export class InMemoryIdempotencyLedger implements IdempotencyLedger {
  private readonly records = new Map<string, IdempotencyRecord>();

  async claim(input: IdempotencyClaim, now = new Date().toISOString()): Promise<IdempotencyClaimResult> {
    this.validate(input);
    const key = this.key(input);
    const existing = this.records.get(key);

    if (existing) {
      if (existing.requestHash !== input.requestHash) {
        return { outcome: 'conflict', record: existing };
      }
      return { outcome: existing.status, record: existing };
    }

    const record: IdempotencyRecord = { ...input, status: 'in_progress', createdAt: now, updatedAt: now };
    this.records.set(key, record);
    return { outcome: 'claimed', record };
  }

  async complete(input: IdempotencyClaim, result: unknown, now = new Date().toISOString()): Promise<IdempotencyRecord> {
    return this.update(input, { status: 'completed', result, updatedAt: now });
  }

  async fail(input: IdempotencyClaim, failureCode: string, now = new Date().toISOString()): Promise<IdempotencyRecord> {
    if (!failureCode.trim()) throw new Error('A failure code is required.');
    return this.update(input, { status: 'failed', failureCode: failureCode.trim(), updatedAt: now });
  }

  private update(input: IdempotencyClaim, patch: Partial<IdempotencyRecord>): IdempotencyRecord {
    this.validate(input);
    const key = this.key(input);
    const existing = this.records.get(key);
    if (!existing || existing.requestHash !== input.requestHash || existing.status !== 'in_progress') {
      throw new Error('No matching in-progress idempotency claim exists.');
    }
    const updated = { ...existing, ...patch } as IdempotencyRecord;
    this.records.set(key, updated);
    return updated;
  }

  private validate(input: IdempotencyClaim): void {
    if (![input.userId, input.capabilityId, input.key, input.requestHash].every((value) => value.trim())) {
      throw new Error('Idempotency claim fields must not be blank.');
    }
  }

  private key(input: IdempotencyClaim): string {
    return [input.userId, input.providerId, input.capabilityId, input.key].join(':');
  }
}
