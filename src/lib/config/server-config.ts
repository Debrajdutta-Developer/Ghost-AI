/**
 * Server-only environment configuration for GHOST AI.
 *
 * Never import this file from client/browser code. All secret credentials
 * (GEMINI_API_KEY, FREEMODEL_DEFAULT_API_KEY, FREEMODEL_ADVANCED_API_KEY) remain server-only.
 */

export type AIProviderName = 'gemini' | 'freemodel';
export type SandboxMode = 'strict' | 'standard';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_FREEMODEL_BASE_URL = 'https://freemodel.in/v1';
export const DEFAULT_AI_TIMEOUT_MS = 30_000;

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

export interface ServerConfig {
  nodeEnv: string;
  port: number;
  aiProvider: AIProviderName;
  aiModel: string;
  aiComplexModel: string;
  aiReviewModel: string;
  aiTimeoutMs: number;
  geminiApiKey: string | undefined;
  freeModelApiKey: string | undefined;
  freeModelDefaultApiKey: string | undefined;
  freeModelAdvancedApiKey: string | undefined;
  freeModelBaseUrl: string;
  minReplicationsForDiscovery: number;
  sandboxMode: SandboxMode;
  institutionalAuthEnabled: boolean;
  neonAuthRequired: boolean;
  neonAuthIssuer?: string;
  neonAuthJwksUrl?: string;
  institutionalIntrospectionUrl: string | undefined;
  institutionalClientId: string | undefined;
  institutionalClientSecret: string | undefined;
  institutionalIssuer: string | undefined;
  institutionalAudience: string | undefined;
  institutionalTenantAllowlist: readonly string[];
  institutionalAuditUrl: string | undefined;
  institutionalAuditToken: string | undefined;
  approvalDatabaseUrl?: string;
  approvalAuditAnchorUrl?: string;
  approvalAuditAnchorToken?: string;
  sourceAllowedHosts: readonly string[];
  sourceRightsBasis: string;
  sourceSnapshotDatabaseUrl?: string;
  sourceSnapshotRetentionDays: number;
  semanticEvidenceEnabled: boolean;
  braveSearchApiKey?: string;
  flowdaApiKey?: string;
  openAlexApiKey?: string;
}

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw || !raw.trim()) {
    return fallback;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function readSecret(raw: string | undefined, placeholders: readonly string[]): string | undefined {
  const value = raw?.trim();
  if (!value || placeholders.includes(value)) {
    return undefined;
  }
  return value;
}

function parseProviderName(raw: string | undefined): AIProviderName {
  const normalized = raw?.trim().toLowerCase() || 'gemini';
  if (normalized === 'gemini' || normalized === 'freemodel') {
    return normalized;
  }
  throw new ConfigurationError(
    `Invalid GHOST_AI_PROVIDER "${raw}". Supported providers are "gemini" and "freemodel".`,
  );
}

function parseHttpsBaseUrl(raw: string | undefined, fallback: string): string {
  const value = raw?.trim();
  if (!value) {
    return fallback;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ConfigurationError('FREEMODEL_BASE_URL must be a valid URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new ConfigurationError('FREEMODEL_BASE_URL must use the https:// protocol.');
  }
  return value.replace(/\/+$/, '');
}

export function loadServerConfig(
  env: Record<string, string | undefined> = process.env,
): ServerConfig {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const port = parsePositiveInt(env.PORT, 3000, 1, 65535);
  const aiProvider = parseProviderName(env.GHOST_AI_PROVIDER);
  const configuredModel = env.GHOST_AI_MODEL?.trim() || '';

  // Never hardcode or assume a FreeModel model ID; require explicit GHOST_AI_MODEL.
  // Preserve default Gemini model for backward compatibility when Gemini is selected.
  const aiModel = configuredModel || (aiProvider === 'gemini' ? DEFAULT_GEMINI_MODEL : '');
  const aiComplexModel = env.GHOST_AI_COMPLEX_MODEL?.trim() || 'gpt-6.2-astra';
  // FreeModel catalogue ID for the independent second-opinion model.
  const aiReviewModel = env.GHOST_AI_REVIEW_MODEL?.trim() || 'claude-haiku-5-5';

  const aiTimeoutMs = parsePositiveInt(
    env.GHOST_AI_TIMEOUT_MS,
    DEFAULT_AI_TIMEOUT_MS,
    1_000,
    120_000,
  );

  const rawSandbox = env.GHOST_SANDBOX_MODE?.trim().toLowerCase();
  const sandboxMode: SandboxMode = rawSandbox === 'standard' ? 'standard' : 'strict';
  const minReplicationsForDiscovery = parsePositiveInt(
    env.GHOST_MIN_REPLICATIONS_FOR_DISCOVERY,
    2,
    1,
    100,
  );

  const geminiApiKey = readSecret(env.GEMINI_API_KEY, [
    'YOUR_GEMINI_API_KEY',
    'MY_GEMINI_API_KEY',
  ]);
  const legacyFreeModelApiKey = readSecret(env.FREEMODEL_API_KEY, [
    'YOUR_FREEMODEL_API_KEY',
    'MY_FREEMODEL_API_KEY',
  ]);
  const freeModelDefaultApiKey = readSecret(env.FREEMODEL_DEFAULT_API_KEY, [
    'YOUR_FREEMODEL_DEFAULT_API_KEY',
    'MY_FREEMODEL_DEFAULT_API_KEY',
  ]) ?? legacyFreeModelApiKey;
  const freeModelAdvancedApiKey = readSecret(env.FREEMODEL_ADVANCED_API_KEY, [
    'YOUR_FREEMODEL_ADVANCED_API_KEY',
    'MY_FREEMODEL_ADVANCED_API_KEY',
  ]) ?? legacyFreeModelApiKey;
  // Legacy alias retained for integrations/tests that still inspect the default key.
  const freeModelApiKey = freeModelDefaultApiKey;
  const freeModelBaseUrl = parseHttpsBaseUrl(
    env.FREEMODEL_BASE_URL,
    DEFAULT_FREEMODEL_BASE_URL,
  );

  const sourceAllowedHosts = [...new Set(
    (env.GHOST_SOURCE_ALLOWED_HOSTS || '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  )];
  if (sourceAllowedHosts.length > 20 || sourceAllowedHosts.some((host) =>
    host.length > 253 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host),
  )) {
    throw new ConfigurationError('GHOST_SOURCE_ALLOWED_HOSTS must contain up to 20 exact public DNS hostnames.');
  }
  const sourceRightsBasis = env.GHOST_SOURCE_RIGHTS_BASIS?.trim() || '';
  if (sourceAllowedHosts.length > 0 && sourceRightsBasis.length < 12) {
    throw new ConfigurationError('GHOST_SOURCE_RIGHTS_BASIS must explain the reviewed access/reuse basis when source hosts are enabled.');
  }
  if (sourceRightsBasis.length > 500) {
    throw new ConfigurationError('GHOST_SOURCE_RIGHTS_BASIS must not exceed 500 characters.');
  }

  const sourceSnapshotDatabaseUrl = env.GHOST_SOURCE_SNAPSHOT_DATABASE_URL?.trim() || undefined;
  if (sourceSnapshotDatabaseUrl) {
    let sourceDbUrl: URL;
    try { sourceDbUrl = new URL(sourceSnapshotDatabaseUrl); } catch { throw new ConfigurationError('GHOST_SOURCE_SNAPSHOT_DATABASE_URL must be a valid PostgreSQL URL.'); }
    if (!['postgres:', 'postgresql:'].includes(sourceDbUrl.protocol) || sourceDbUrl.hash) {
      throw new ConfigurationError('GHOST_SOURCE_SNAPSHOT_DATABASE_URL must use the PostgreSQL protocol and must not contain a fragment.');
    }
  }
  const sourceSnapshotRetentionDays = parsePositiveInt(
    env.GHOST_SOURCE_SNAPSHOT_RETENTION_DAYS,
    30,
    1,
    3650,
  );

  const approvalDatabaseUrl = env.GHOST_APPROVAL_DATABASE_URL?.trim() || undefined;
  const approvalAuditAnchorUrl = env.GHOST_APPROVAL_ANCHOR_URL?.trim() || undefined;
  const approvalAuditAnchorToken = readSecret(env.GHOST_APPROVAL_ANCHOR_TOKEN, ['YOUR_APPROVAL_AUDIT_ANCHOR_TOKEN']);
  if (Boolean(approvalAuditAnchorUrl) !== Boolean(approvalAuditAnchorToken)) {
    throw new ConfigurationError('GHOST_APPROVAL_ANCHOR_URL and GHOST_APPROVAL_ANCHOR_TOKEN must be configured together.');
  }
  if (approvalAuditAnchorUrl) {
    let anchorUrl: URL;
    try { anchorUrl = new URL(approvalAuditAnchorUrl); } catch { throw new ConfigurationError('GHOST_APPROVAL_ANCHOR_URL must be a valid HTTPS URL.'); }
    if (anchorUrl.protocol !== 'https:' || anchorUrl.username || anchorUrl.password || anchorUrl.hash || anchorUrl.hostname.endsWith('.invalid')) {
      throw new ConfigurationError('GHOST_APPROVAL_ANCHOR_URL must use HTTPS and must not contain credentials or a fragment.');
    }
  }
  if (approvalDatabaseUrl) {
    let databaseUrl: URL;
    try { databaseUrl = new URL(approvalDatabaseUrl); } catch { throw new ConfigurationError('GHOST_APPROVAL_DATABASE_URL must be a valid PostgreSQL URL.'); }
    if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol) || databaseUrl.hash) {
      throw new ConfigurationError('GHOST_APPROVAL_DATABASE_URL must use the PostgreSQL protocol and must not contain a fragment.');
    }
  }

  const authValues = {
    url: env.GHOST_INSTITUTIONAL_INTROSPECTION_URL?.trim() || undefined,
    clientId: readSecret(env.GHOST_INSTITUTIONAL_CLIENT_ID, ['YOUR_SERVER_CLIENT_ID']),
    clientSecret: readSecret(env.GHOST_INSTITUTIONAL_CLIENT_SECRET, ['YOUR_SERVER_CLIENT_SECRET']),
    issuer: env.GHOST_INSTITUTIONAL_ISSUER?.trim() || undefined,
    audience: env.GHOST_INSTITUTIONAL_AUDIENCE?.trim() || undefined,
    tenants: (env.GHOST_INSTITUTIONAL_TENANT_ALLOWLIST || '').split(',').map((v) => v.trim()).filter((v) => Boolean(v) && v !== 'YOUR_APPROVED_TENANT_ID'),
    auditUrl: env.GHOST_INSTITUTIONAL_AUDIT_URL?.trim() || undefined,
    auditToken: readSecret(env.GHOST_INSTITUTIONAL_AUDIT_TOKEN, ['YOUR_AUDIT_SERVICE_TOKEN']),
  };
  const authConfigured = Object.values(authValues).some((value) => Array.isArray(value) ? value.length > 0 : Boolean(value));
  const authComplete = Boolean(authValues.url && authValues.clientId && authValues.clientSecret && authValues.issuer && authValues.audience && authValues.tenants.length && authValues.auditUrl && authValues.auditToken);
  if (authConfigured && !authComplete) {
    throw new ConfigurationError('Institutional authorization configuration is incomplete; all issuer, audience, introspection, client, and tenant allowlist settings are required.');
  }
  if (authValues.url) {
    let authUrl: URL;
    try { authUrl = new URL(authValues.url); } catch { throw new ConfigurationError('Institutional introspection URL must be a valid HTTPS URL.'); }
    if (authUrl.protocol !== 'https:' || authUrl.username || authUrl.password || authUrl.hash || authUrl.hostname.endsWith('.invalid')) {
      throw new ConfigurationError('Institutional introspection URL must use HTTPS and must not contain credentials or a fragment.');
    }
  }
  if (authValues.auditUrl) {
    let auditUrl: URL;
    try { auditUrl = new URL(authValues.auditUrl); } catch { throw new ConfigurationError('Institutional audit URL must be a valid HTTPS URL.'); }
    if (auditUrl.protocol !== 'https:' || auditUrl.username || auditUrl.password || auditUrl.hash || auditUrl.hostname.endsWith('.invalid')) {
      throw new ConfigurationError('Institutional audit URL must use HTTPS and must not contain credentials or a fragment.');
    }
  }
  if (authValues.issuer) {
    let issuerUrl: URL;
    try { issuerUrl = new URL(authValues.issuer); } catch { throw new ConfigurationError('Institutional issuer must be a valid HTTPS URL.'); }
    if (issuerUrl.protocol !== 'https:' || issuerUrl.username || issuerUrl.password || issuerUrl.hash || issuerUrl.hostname.endsWith('.invalid')) {
      throw new ConfigurationError('Institutional issuer must use HTTPS and must not contain credentials or a fragment.');
    }
  }

  const neonAuthRequired = env.GHOST_AUTH_REQUIRED?.trim().toLowerCase() === 'true';
  const neonAuthIssuerRaw = env.GHOST_AUTH_ISSUER?.trim() || undefined;
  const neonAuthJwksUrl = env.GHOST_AUTH_JWKS_URL?.trim() || undefined;
  if ((neonAuthIssuerRaw || neonAuthJwksUrl) && !(neonAuthIssuerRaw && neonAuthJwksUrl)) {
    throw new ConfigurationError('GHOST_AUTH_ISSUER and GHOST_AUTH_JWKS_URL must be configured together.');
  }
  if (neonAuthRequired && !(neonAuthIssuerRaw && neonAuthJwksUrl)) {
    throw new ConfigurationError('GHOST_AUTH_REQUIRED=true requires GHOST_AUTH_ISSUER and GHOST_AUTH_JWKS_URL.');
  }
  let neonAuthIssuer: string | undefined;
  if (neonAuthIssuerRaw && neonAuthJwksUrl) {
    try {
      const issuer = new URL(neonAuthIssuerRaw);
      const jwks = new URL(neonAuthJwksUrl);
      if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.pathname !== '/' || issuer.search || issuer.hash ||
          jwks.protocol !== 'https:' || jwks.username || jwks.password || jwks.hash) {
        throw new Error('invalid URL');
      }
      neonAuthIssuer = issuer.origin;
    } catch {
      throw new ConfigurationError('GHOST_AUTH_ISSUER must be an HTTPS origin and GHOST_AUTH_JWKS_URL must be a valid HTTPS URL.');
    }
  }

  return {
    nodeEnv,
    port,
    aiProvider,
    aiModel,
    aiComplexModel,
    aiReviewModel,
    aiTimeoutMs,
    geminiApiKey,
    freeModelApiKey,
    freeModelDefaultApiKey,
    freeModelAdvancedApiKey,
    freeModelBaseUrl,
    minReplicationsForDiscovery,
    sandboxMode,
    institutionalAuthEnabled: authComplete,
    neonAuthRequired,
    neonAuthIssuer,
    neonAuthJwksUrl,
    institutionalIntrospectionUrl: authValues.url,
    institutionalClientId: authValues.clientId,
    institutionalClientSecret: authValues.clientSecret,
    institutionalIssuer: authValues.issuer,
    institutionalAudience: authValues.audience,
    institutionalTenantAllowlist: authValues.tenants,
    institutionalAuditUrl: authValues.auditUrl,
    institutionalAuditToken: authValues.auditToken,
    approvalDatabaseUrl,
    approvalAuditAnchorUrl,
    approvalAuditAnchorToken,
    sourceAllowedHosts,
    sourceRightsBasis,
    sourceSnapshotDatabaseUrl,
    sourceSnapshotRetentionDays,
    semanticEvidenceEnabled: env.GHOST_SEMANTIC_EVIDENCE_ENABLED?.trim().toLowerCase() === 'true',
    braveSearchApiKey: readSecret(env.BRAVE_SEARCH_API_KEY, ['YOUR_BRAVE_SEARCH_API_KEY']),
    flowdaApiKey: readSecret(env.FLOWDA_API_KEY, ['YOUR_FLOWDA_API_KEY']),
    openAlexApiKey: readSecret(env.OPENALEX_API_KEY, ['YOUR_OPENALEX_API_KEY']),
  };
}
