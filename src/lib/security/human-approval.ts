import { createHash, randomUUID } from 'node:crypto';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'revoked' | 'consumed';

export interface ApprovalPrincipal {
  subject: string;
  tenantId: string;
  verified: true;
  active: true;
  expiresAt: number;
  scopes: readonly string[];
}

export function approvalPrincipalFromTrusted(principal: import('../ai/orchestrator.ts').TrustedPrincipal): ApprovalPrincipal {
  if (principal.verified !== true || principal.active !== true || principal.revoked !== false) {
    throw new ApprovalError('UNTRUSTED_PRINCIPAL');
  }
  return {
    subject: principal.subject,
    tenantId: principal.tenantId,
    verified: true,
    active: true,
    expiresAt: principal.authorizationExpiresAt,
    scopes: principal.scopes ?? [],
  };
}

export interface ApprovalRequest {
  id: string;
  version: number;
  tenantId: string;
  requesterSubject: string;
  action: string;
  justification: string;
  payloadHash: string;
  createdAt: string;
  expiresAt: string;
  status: ApprovalStatus;
  policyVersion: string;
  reviewerSubject?: string;
  decidedAt?: string;
  decisionReason?: string;
  consumedAt?: string;
}

export interface ApprovalAuditEvent {
  id: string;
  occurredAt: string;
  requestId: string;
  tenantId: string;
  actorSubject: string;
  eventType: 'requested' | 'approved' | 'rejected' | 'expired' | 'revoked' | 'consumed';
  requestVersion: number;
  payloadHash: string;
  previousHash: string;
  eventHash: string;
}

export function hashApprovalAuditEvent(
  event: Omit<ApprovalAuditEvent, 'eventHash'>,
): string {
  return sha256(canonicalizeApprovalValue(event));
}

export interface ApprovalRepository {
  /** Must atomically persist the request and its first audit event. */
  create(request: ApprovalRequest, event: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'>): Promise<void>;
  get(id: string): Promise<ApprovalRequest | undefined>;
  /**
   * Must atomically compare version, persist the new request, and append the
   * hash-chained audit event. A false result means the version was changed.
   */
  transition(
    id: string,
    expectedVersion: number,
    next: ApprovalRequest,
    event: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'>,
  ): Promise<boolean>;
}

export class ApprovalError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_REQUEST'
      | 'UNTRUSTED_PRINCIPAL'
      | 'NOT_FOUND'
      | 'NOT_PENDING'
      | 'SELF_APPROVAL'
      | 'REVIEW_SCOPE_REQUIRED'
      | 'REQUEST_EXPIRED'
      | 'PAYLOAD_MISMATCH'
      | 'TENANT_MISMATCH'
      | 'REQUESTER_MISMATCH'
      | 'CONCURRENT_UPDATE'
      | 'NOT_APPROVED',
  ) {
    super(code);
    this.name = 'ApprovalError';
  }
}

const REVIEW_SCOPE = 'ghost:approval:review';
const DEFAULT_TTL_MS = 15 * 60 * 1000;
const POLICY_VERSION = 'approval-policy-v1';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function canonicalizeApprovalValue(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map(canonicalizeApprovalValue).join(',') + ']';
  const object = value as Record<string, unknown>;
  return '{' + Object.keys(object).sort().map((key) => JSON.stringify(key) + ':' + canonicalizeApprovalValue(object[key])).join(',') + '}';
}

export function hashApprovalPayload(action: string, payload: unknown): string {
  return sha256(canonicalizeApprovalValue({ action, payload }));
}

function assertPrincipal(principal: ApprovalPrincipal): void {
  if (
    !principal ||
    principal.verified !== true ||
    principal.active !== true ||
    !principal.subject?.trim() ||
    !principal.tenantId?.trim() ||
    !Number.isFinite(principal.expiresAt) ||
    principal.expiresAt <= Date.now()
  ) throw new ApprovalError('UNTRUSTED_PRINCIPAL');
}

function eventInput(
  request: ApprovalRequest,
  actorSubject: string,
  eventType: ApprovalAuditEvent['eventType'],
  occurredAt: string,
): Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'> {
  return {
    id: randomUUID(),
    occurredAt,
    requestId: request.id,
    tenantId: request.tenantId,
    actorSubject,
    eventType,
    requestVersion: request.version,
    payloadHash: request.payloadHash,
  };
}

export class HumanApprovalEngine {
  constructor(
    private readonly repository: ApprovalRepository,
    private readonly now: () => number = Date.now,
  ) {}

  async request(
    requester: ApprovalPrincipal,
    input: { action: string; justification: string; payload: unknown; ttlMs?: number },
  ): Promise<ApprovalRequest> {
    assertPrincipal(requester);
    const action = input.action?.trim();
    const justification = input.justification?.trim();
    const ttl = input.ttlMs ?? DEFAULT_TTL_MS;
    if (!action || action.length > 120 || !justification || justification.length > 2000 ||
        !Number.isFinite(ttl) || ttl < 60_000 || ttl > 60 * 60 * 1000) {
      throw new ApprovalError('INVALID_REQUEST');
    }
    const created = this.now();
    const record: ApprovalRequest = {
      id: randomUUID(),
      version: 1,
      tenantId: requester.tenantId,
      requesterSubject: requester.subject,
      action,
      justification,
      payloadHash: hashApprovalPayload(action, input.payload),
      createdAt: new Date(created).toISOString(),
      expiresAt: new Date(created + ttl).toISOString(),
      status: 'pending',
      policyVersion: POLICY_VERSION,
    };
    await this.repository.create(record, eventInput(record, requester.subject, 'requested', record.createdAt));
    return record;
  }

  async decide(
    reviewer: ApprovalPrincipal,
    requestId: string,
    decision: 'approve' | 'reject',
    reason: string,
  ): Promise<ApprovalRequest> {
    assertPrincipal(reviewer);
    if (!reviewer.scopes.includes(REVIEW_SCOPE)) throw new ApprovalError('REVIEW_SCOPE_REQUIRED');
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length > 2000) throw new ApprovalError('INVALID_REQUEST');
    const current = await this.repository.get(requestId);
    if (!current) throw new ApprovalError('NOT_FOUND');
    if (current.tenantId !== reviewer.tenantId) throw new ApprovalError('TENANT_MISMATCH');
    if (current.requesterSubject === reviewer.subject) throw new ApprovalError('SELF_APPROVAL');
    if (current.status !== 'pending') throw new ApprovalError('NOT_PENDING');
    const now = this.now();
    if (Date.parse(current.expiresAt) <= now) {
      const expired = { ...current, version: current.version + 1, status: 'expired' as const };
      const ok = await this.repository.transition(current.id, current.version, expired,
        eventInput(expired, reviewer.subject, 'expired', new Date(now).toISOString()));
      if (!ok) throw new ApprovalError('CONCURRENT_UPDATE');
      throw new ApprovalError('REQUEST_EXPIRED');
    }
    const next: ApprovalRequest = {
      ...current,
      version: current.version + 1,
      status: decision === 'approve' ? 'approved' : 'rejected',
      reviewerSubject: reviewer.subject,
      decidedAt: new Date(now).toISOString(),
      decisionReason: cleanReason,
    };
    const ok = await this.repository.transition(current.id, current.version, next,
      eventInput(next, reviewer.subject, decision === 'approve' ? 'approved' : 'rejected', next.decidedAt as string));
    if (!ok) throw new ApprovalError('CONCURRENT_UPDATE');
    return next;
  }

  async revoke(
    actor: ApprovalPrincipal,
    requestId: string,
    reason: string,
  ): Promise<ApprovalRequest> {
    assertPrincipal(actor);
    if (!actor.scopes.includes(REVIEW_SCOPE)) throw new ApprovalError('REVIEW_SCOPE_REQUIRED');
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length > 2000) throw new ApprovalError('INVALID_REQUEST');
    const current = await this.repository.get(requestId);
    if (!current) throw new ApprovalError('NOT_FOUND');
    if (current.tenantId !== actor.tenantId) throw new ApprovalError('TENANT_MISMATCH');
    if (current.status !== 'approved') throw new ApprovalError('NOT_APPROVED');
    const now = this.now();
    const next: ApprovalRequest = {
      ...current,
      version: current.version + 1,
      status: 'revoked',
      decisionReason: cleanReason,
    };
    const ok = await this.repository.transition(current.id, current.version, next,
      eventInput(next, actor.subject, 'revoked', new Date(now).toISOString()));
    if (!ok) throw new ApprovalError('CONCURRENT_UPDATE');
    return next;
  }

  async consume(
    requester: ApprovalPrincipal,
    requestId: string,
    action: string,
    payload: unknown,
  ): Promise<ApprovalRequest> {
    assertPrincipal(requester);
    const current = await this.repository.get(requestId);
    if (!current) throw new ApprovalError('NOT_FOUND');
    if (current.tenantId !== requester.tenantId) throw new ApprovalError('TENANT_MISMATCH');
    if (current.requesterSubject !== requester.subject) throw new ApprovalError('REQUESTER_MISMATCH');
    if (current.status !== 'approved') throw new ApprovalError('NOT_APPROVED');
    const now = this.now();
    if (Date.parse(current.expiresAt) <= now) {
      const expired: ApprovalRequest = { ...current, version: current.version + 1, status: 'expired' };
      const ok = await this.repository.transition(current.id, current.version, expired,
        eventInput(expired, requester.subject, 'expired', new Date(now).toISOString()));
      if (!ok) throw new ApprovalError('CONCURRENT_UPDATE');
      throw new ApprovalError('REQUEST_EXPIRED');
    }
    if (current.action !== action || current.payloadHash !== hashApprovalPayload(action, payload)) {
      throw new ApprovalError('PAYLOAD_MISMATCH');
    }
    const next: ApprovalRequest = { ...current, version: current.version + 1, status: 'consumed', consumedAt: new Date(now).toISOString() };
    const ok = await this.repository.transition(current.id, current.version, next,
      eventInput(next, requester.subject, 'consumed', next.consumedAt as string));
    if (!ok) throw new ApprovalError('CONCURRENT_UPDATE');
    return next;
  }
}

/**
 * Test-only adapter. Production must implement ApprovalRepository with a
 * transactional database and append-only audit table. This adapter is volatile.
 */
export class InMemoryApprovalRepository implements ApprovalRepository {
  private readonly requests = new Map<string, ApprovalRequest>();
  private readonly events: ApprovalAuditEvent[] = [];

  async create(request: ApprovalRequest, event: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'>): Promise<void> {
    if (this.requests.has(request.id)) throw new Error('duplicate_approval_id');
    this.requests.set(request.id, structuredClone(request));
    this.append(event);
  }

  async get(id: string): Promise<ApprovalRequest | undefined> {
    const value = this.requests.get(id);
    return value ? structuredClone(value) : undefined;
  }

  async transition(
    id: string,
    expectedVersion: number,
    next: ApprovalRequest,
    event: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'>,
  ): Promise<boolean> {
    const current = this.requests.get(id);
    if (!current || current.version !== expectedVersion) return false;
    this.requests.set(id, structuredClone(next));
    this.append(event);
    return true;
  }

  private append(event: Omit<ApprovalAuditEvent, 'previousHash' | 'eventHash'>): void {
    const previousHash = this.events.at(-1)?.eventHash ?? 'GENESIS';
    const eventHash = sha256(canonicalizeApprovalValue({ ...event, previousHash }));
    this.events.push({ ...event, previousHash, eventHash });
  }

  getAuditEvents(): ApprovalAuditEvent[] {
    return structuredClone(this.events);
  }

  verifyAuditChain(): boolean {
    let previousHash = 'GENESIS';
    for (const event of this.events) {
      if (event.previousHash !== previousHash) return false;
      const { eventHash, ...rest } = event;
      if (sha256(canonicalizeApprovalValue(rest)) !== eventHash) return false;
      previousHash = eventHash;
    }
    return true;
  }
}
