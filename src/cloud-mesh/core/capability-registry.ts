import type {
  CapabilityAuthorizationRequest,
  CapabilityDescriptor,
} from './types';

export class CapabilityRegistryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CapabilityRegistryError';
  }
}

export class CapabilityRegistry {
  private readonly entries = new Map<string, CapabilityDescriptor>();

  register(capability: CapabilityDescriptor): void {
    if (!capability.id.trim() || !Number.isInteger(capability.version) || capability.version < 1) {
      throw new CapabilityRegistryError('Capability requires a stable ID and positive integer version.');
    }
    if (!capability.description.trim()) {
      throw new CapabilityRegistryError('Capability description is required.');
    }
    const key = this.key(capability.id, capability.version);
    if (this.entries.has(key)) {
      throw new CapabilityRegistryError(`Capability already registered: ${key}`);
    }
    this.entries.set(key, Object.freeze({
      ...capability,
      requiredScopes: Object.freeze([...capability.requiredScopes]),
    }));
  }

  resolve(id: string, version: number): CapabilityDescriptor {
    const capability = this.entries.get(this.key(id, version));
    if (!capability) {
      throw new CapabilityRegistryError(`Unknown capability: ${id}@${version}`);
    }
    return capability;
  }

  list(): CapabilityDescriptor[] {
    return Array.from(this.entries.values());
  }

  private key(id: string, version: number): string {
    return `${id.trim()}@${version}`;
  }
}

export function assertCapabilityAuthorized(request: CapabilityAuthorizationRequest): void {
  const { userId, capability, grants, approvalGranted } = request;
  const grant = grants.find((item) => item.userId === userId && item.providerId === capability.providerId);

  if (!grant?.connected) {
    throw new CapabilityRegistryError('Provider is not connected for this user.');
  }

  if (grant.expiresAt) {
    const expiry = Date.parse(grant.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= Date.parse(request.now ?? new Date().toISOString())) {
      throw new CapabilityRegistryError('Provider authorization is expired or has an invalid expiry timestamp.');
    }
  }

  const grantedScopes = new Set(grant.scopes);
  const missingScopes = capability.requiredScopes.filter((scope) => !grantedScopes.has(scope));
  if (missingScopes.length > 0) {
    throw new CapabilityRegistryError(`Missing provider scopes: ${missingScopes.join(', ')}`);
  }

  const approvalRequired = capability.requiresApproval ||
    capability.operation === 'write' ||
    capability.risk === 'high' ||
    capability.risk === 'critical';

  if (approvalRequired && !approvalGranted) {
    throw new CapabilityRegistryError('Explicit user approval is required for this capability.');
  }
}

export function assertCapabilityInput(capability: CapabilityDescriptor, input: unknown): void {
  if (!capability.validateInput(input)) {
    throw new CapabilityRegistryError('Capability input failed validation.');
  }
}
