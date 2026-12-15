export type CloudMeshProviderId = 'github' | 'cloudflare' | 'google-drive' | 'neon' | 'render' | 'vercel';

export type CloudMeshRiskTier = 'low' | 'medium' | 'high' | 'critical';
export type CloudMeshOperation = 'read' | 'write';

export type CloudMeshTaskStatus =
  | 'planned'
  | 'awaiting_approval'
  | 'approved'
  | 'queued'
  | 'running'
  | 'verifying'
  | 'succeeded'
  | 'blocked'
  | 'failed'
  | 'rollback_required'
  | 'rolled_back'
  | 'cancelled';

export interface CloudMeshTask {
  id: string;
  userId: string;
  goal: string;
  status: CloudMeshTaskStatus;
  createdAt: string;
  updatedAt: string;
  providerId?: CloudMeshProviderId;
  capabilityId?: string;
  approvedAt?: string;
  sourceCommitSha?: string;
  failureCode?: string;
}

export interface ProviderGrant {
  userId: string;
  providerId: CloudMeshProviderId;
  scopes: readonly string[];
  connected: boolean;
  expiresAt?: string;
}

export type QuotaState = 'available' | 'limited' | 'unknown' | 'unavailable';

export interface ProviderQuotaSnapshot {
  providerId: CloudMeshProviderId;
  state: QuotaState;
  observedAt: string;
  remaining?: number;
  resetAt?: string;
  retryAfterSeconds?: number;
}

export interface CapabilityDescriptor {
  id: string;
  version: number;
  providerId: CloudMeshProviderId;
  operation: CloudMeshOperation;
  risk: CloudMeshRiskTier;
  requiredScopes: readonly string[];
  requiresApproval: boolean;
  description: string;
  validateInput(input: unknown): boolean;
}

export interface CapabilityAuthorizationRequest {
  userId: string;
  capability: CapabilityDescriptor;
  grants: readonly ProviderGrant[];
  approvalGranted: boolean;
  now?: string;
}

export interface IdempotencyClaim {
  userId: string;
  providerId: CloudMeshProviderId;
  capabilityId: string;
  key: string;
  requestHash: string;
}

export type IdempotencyStatus = 'in_progress' | 'completed' | 'failed';

export interface IdempotencyRecord extends IdempotencyClaim {
  status: IdempotencyStatus;
  createdAt: string;
  updatedAt: string;
  result?: unknown;
  failureCode?: string;
}

export interface ProviderCandidate {
  providerId: CloudMeshProviderId;
  supportsCapability: boolean;
  authorized: boolean;
  quota: ProviderQuotaSnapshot;
  priority: number;
}

export interface ProviderSelectionPolicy {
  preferredProviderId?: CloudMeshProviderId;
  allowFallback: boolean;
  dataTransferApproved: boolean;
  allowUnknownQuota: boolean;
}
