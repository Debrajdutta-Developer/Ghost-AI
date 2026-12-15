import { Hono, type Context } from 'hono';
import {
  createManagedAuthMiddleware,
  type ManagedAuthBindings,
  type ManagedAuthVariables,
} from './auth';
import { PostgresCloudMeshTaskRepository } from '../db/postgres-task-repository';
import { PostgresCloudMeshBackupRepository, validateCloudMeshBackupSnapshot } from '../db/postgres-backup-repository';
import { PostgresOAuthStateStore } from '../db/postgres-oauth-state-store';
import { PostgresProviderGrantRepository } from '../db/postgres-provider-grant-repository';
import { EncryptedCredentialVault } from '../security/credential-vault';
import { CloudflareSecretKeyring, type CloudflareVaultBindings } from '../security/cloudflare-secret-keyring';
import { OAuthPkceService } from '../security/oauth-pkce';
import { GitHubOAuthClient } from '../providers/github-oauth';
import { GoogleOAuthClient, GoogleDriveBackupClient } from '../providers/google-drive';
import { GitHubAppInstallationTokenProvider, type GitHubAppTokenBindings } from '../providers/github-app-token';
import { PostgresSecurityGateRepository } from '../db/postgres-security-gate-repository';
import { verifyGitHubActionsWebhook, verifyGitHubWebhookSignature, verifyGitHubActionsRunWithApi } from '../security/github-actions-verifier';
import type { CloudMeshProviderId } from '../core/types';
import { probeHyperdrive } from '../db/hyperdrive-probe';
import { CapabilityRegistry } from '../core/capability-registry';
import { executeCapability } from '../core/provider-execution';
import { PostgresIdempotencyLedger } from '../db/postgres-idempotency-ledger';
import { PostgresProviderExecutionAudit } from '../db/postgres-provider-execution-audit';
import { CloudflarePagesReadAdapter } from '../providers/cloudflare-pages-read';
import { NeonManagementReadAdapter } from '../providers/neon-management-read';
import { RenderServicesReadAdapter } from '../providers/render-services-read';
import { VercelProjectsReadAdapter } from '../providers/vercel-projects-read';
import { GitHubUserReadAdapter } from '../providers/github-user-read';
import { GoogleDriveReadAdapter } from '../providers/google-drive-read';
import { ProviderCredentialConnectionService } from '../providers/provider-credential-connection';
import { PostgresVaultCredentialResolver } from '../providers/postgres-vault-credential-resolver';

export interface ControlPlaneBindings extends ManagedAuthBindings, CloudflareVaultBindings, GitHubAppTokenBindings {
  APP_ORIGIN?: string;
  CONTROL_PLANE_ORIGIN?: string;
  GITHUB_OAUTH_CLIENT_ID?: string;
  GITHUB_OAUTH_CLIENT_SECRET?: string;
  GHOST_GITHUB_REPOSITORY?: string;
  GITHUB_SECURITY_GATE_WORKFLOW_ID?: string;
  GITHUB_SECURITY_GATE_REF?: string;
  GITHUB_WEBHOOK_SECRET?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  HYPERDRIVE?: { connectionString: string };
}

type WorkerEnv = {
  Bindings: ControlPlaneBindings;
  Variables: ManagedAuthVariables;
};

const PROVIDERS = new Set<CloudMeshProviderId>([
  'github',
  'cloudflare',
  'google-drive',
  'neon',
  'render',
  'vercel',
]);

const securityHeaders: Record<string, string> = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

async function readJsonBody(context: Context<WorkerEnv>) {
  const raw = await context.req.text();
  if (new TextEncoder().encode(raw).byteLength > 16_384) {
    return { ok: false as const, response: context.json({ error: 'payload_too_large' }, 413) };
  }

  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false as const, response: context.json({ error: 'invalid_json_body' }, 400) };
    }
    return { ok: true as const, value: value as Record<string, unknown> };
  } catch {
    return { ok: false as const, response: context.json({ error: 'invalid_json_body' }, 400) };
  }
}


const READ_CAPABILITIES = new CapabilityRegistry();
READ_CAPABILITIES.register({
  id: 'cloudflare.pages.projects.list', version: 1, providerId: 'cloudflare',
  operation: 'read', risk: 'low', requiredScopes: [], requiresApproval: false,
  description: 'List sanitized Cloudflare Pages project metadata.',
  validateInput: (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (value as Record<string, unknown>).action === 'pages.projects.list' &&
    typeof (value as Record<string, unknown>).accountId === 'string' &&
    /^[a-f0-9]{32}$/i.test((value as Record<string, string>).accountId)),
});
READ_CAPABILITIES.register({
  id: 'neon.projects.list', version: 1, providerId: 'neon',
  operation: 'read', risk: 'low', requiredScopes: [], requiresApproval: false,
  description: 'List sanitized Neon project metadata.',
  validateInput: (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (value as Record<string, unknown>).action === 'projects.list'),
});
READ_CAPABILITIES.register({
  id: 'github.user.profile.read', version: 1, providerId: 'github',
  operation: 'read', risk: 'low', requiredScopes: ['read:user'], requiresApproval: false,
  description: 'Read the connected GitHub account profile only.',
  validateInput: (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (value as Record<string, unknown>).action === 'user.profile.read'),
});
READ_CAPABILITIES.register({
  id: 'google-drive.backups.list', version: 1, providerId: 'google-drive',
  operation: 'read', risk: 'low',
  requiredScopes: ['https://www.googleapis.com/auth/drive.file'], requiresApproval: false,
  description: 'List only Ghost AI backup files tagged to the authenticated owner.',
  validateInput: (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (value as Record<string, unknown>).action === 'backups.list'),
});
READ_CAPABILITIES.register({
  id: 'neon.branches.list', version: 1, providerId: 'neon',
  operation: 'read', risk: 'low', requiredScopes: [], requiresApproval: false,
  description: 'List sanitized Neon branch metadata for one project.',
  validateInput: (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (value as Record<string, unknown>).action === 'branches.list' &&
    typeof (value as Record<string, unknown>).projectId === 'string' &&
    /^[a-z0-9-]{3,64}$/.test((value as Record<string, string>).projectId)),
});

READ_CAPABILITIES.register({
  id: 'render.services.list', version: 1, providerId: 'render',
  operation: 'read', risk: 'low', requiredScopes: [], requiresApproval: false,
  description: 'List sanitized Render service metadata without environment variables.',
  validateInput: (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (value as Record<string, unknown>).action === 'services.list' &&
    ((value as Record<string, unknown>).limit === undefined ||
      (Number.isInteger((value as Record<string, unknown>).limit) &&
       Number((value as Record<string, unknown>).limit) >= 1 &&
       Number((value as Record<string, unknown>).limit) <= 10))),
});
READ_CAPABILITIES.register({
  id: 'vercel.projects.list', version: 1, providerId: 'vercel',
  operation: 'read', risk: 'low', requiredScopes: [], requiresApproval: false,
  description: 'List sanitized Vercel project metadata without environment variables.',
  validateInput: (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (value as Record<string, unknown>).action === 'projects.list' &&
    ((value as Record<string, unknown>).limit === undefined ||
      (Number.isInteger((value as Record<string, unknown>).limit) &&
       Number((value as Record<string, unknown>).limit) >= 1 &&
       Number((value as Record<string, unknown>).limit) <= 20)) &&
    ((value as Record<string, unknown>).teamId === undefined ||
      (typeof (value as Record<string, unknown>).teamId === 'string' &&
       /^[A-Za-z0-9_-]{3,128}$/.test((value as Record<string, string>).teamId)))),
});

function providerCallbackRedirect(env: ControlPlaneBindings, provider: 'github' | 'google-drive'): string | null {
  const configuredOrigin = (env.APP_ORIGIN ?? '').split(',').map((item) => item.trim()).filter(Boolean)[0];
  if (!configuredOrigin) return null;
  try {
    const origin = new URL(configuredOrigin);
    if (origin.protocol !== 'https:' || origin.username || origin.password ||
        origin.pathname !== '/' || origin.search || origin.hash) return null;
    const target = new URL('/', origin);
    target.searchParams.set('cloudMesh', 'connected');
    target.searchParams.set('provider', provider);
    return target.toString();
  } catch {
    return null;
  }
}

async function requestDigest(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return 'sha256:' + Array.from(new Uint8Array(digest))
    .map((item) => item.toString(16).padStart(2, '0')).join('');
}

function getTaskRepository(context: { env: ControlPlaneBindings }) {
  const connectionString = context.env.HYPERDRIVE?.connectionString;
  if (!connectionString) return null;
  return new PostgresCloudMeshTaskRepository(connectionString);
}

export function createControlPlaneApp(options: {
  probeDatabase?: (connectionString: string) => Promise<boolean>;
} = {}) {
  const app = new Hono<WorkerEnv>();
  const runDatabaseProbe = options.probeDatabase ?? probeHyperdrive;

  app.use('*', async (context, next) => {
    await next();
    for (const [name, value] of Object.entries(securityHeaders)) {
      context.header(name, value);
    }
    context.header('X-Request-Id', crypto.randomUUID());

    const origin = context.req.header('Origin');
    const configuredOrigins = (context.env?.APP_ORIGIN ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    if (origin && configuredOrigins.includes(origin)) {
      context.header('Access-Control-Allow-Origin', origin);
      context.header('Access-Control-Allow-Credentials', 'true');
      context.header('Vary', 'Origin');
    }
  });

  app.options('*', (context) => {
    const origin = context.req.header('Origin');
    const configuredOrigins = (context.env?.APP_ORIGIN ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    if (!origin || !configuredOrigins.includes(origin)) {
      return context.body(null, 403);
    }

    context.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    context.header(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Idempotency-Key',
    );
    context.header('Access-Control-Max-Age', '600');
    return context.body(null, 204);
  });

  app.get('/healthz', (context) =>
    context.json({ status: 'ok', service: 'ghost-ai-cloud-mesh-control-plane' }),
  );

  app.get('/readyz', async (context) => {
    const missing: string[] = [];
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    const hasNeonAuth = Boolean(context.env?.NEON_AUTH_BASE_URL && context.env?.NEON_AUTH_JWKS_URL);
    const hasOriginAllowlist = Boolean(context.env?.APP_ORIGIN);
    const activeVaultVersion = context.env?.VAULT_ACTIVE_KEY_VERSION;
    const encodedVaultKey = activeVaultVersion === '1' ? context.env?.VAULT_KEY_V1
      : activeVaultVersion === '2' ? context.env?.VAULT_KEY_V2
        : activeVaultVersion === '3' ? context.env?.VAULT_KEY_V3 : undefined;
    let hasVaultKey = false;
    if (encodedVaultKey && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encodedVaultKey)) {
      try { hasVaultKey = atob(encodedVaultKey).length === 32; } catch { hasVaultKey = false; }
    }
    let databaseProbe: 'not_checked' | 'available' | 'unavailable' = 'not_checked';

    if (!connectionString) missing.push('hyperdrive_binding');
    if (!context.env?.NEON_AUTH_BASE_URL) missing.push('neon_auth_base_url');
    if (!context.env?.NEON_AUTH_JWKS_URL) missing.push('neon_auth_jwks_url');
    if (!hasOriginAllowlist) missing.push('origin_allowlist');
    if (!hasVaultKey) missing.push('provider_vault_key');

    if (connectionString) {
      const databaseAvailable = await runDatabaseProbe(connectionString).catch(() => false);
      databaseProbe = databaseAvailable ? 'available' : 'unavailable';
      if (!databaseAvailable) missing.push('hyperdrive_database_unavailable');
    }

    const checks = {
      hyperdrive_binding: connectionString ? 'configured' : 'missing',
      hyperdrive_database: databaseProbe,
      neon_auth: hasNeonAuth ? 'configured' : 'missing',
      origin_allowlist: hasOriginAllowlist ? 'configured' : 'missing',
      provider_execution: hasVaultKey ? 'implemented' : 'vault_key_missing',
    } as const;

    if (missing.length > 0) {
      return context.json({ status: 'blocked', missing, checks }, 503);
    }

    return context.json({ status: 'ready', missing: [], checks }, 200);
  });

  app.use('/api/v1/*', createManagedAuthMiddleware());

  app.get('/api/v1/me', (context) =>
    context.json({ userId: context.get('authenticatedUserId') }),
  );

  // Return only owner-scoped connection metadata. Credential material never leaves the vault.
  app.get('/api/v1/providers', async (context) => {
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'provider_listing_unavailable' }, 503);
    const userId = context.get('authenticatedUserId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    const providerIds: CloudMeshProviderId[] = ['github', 'cloudflare', 'google-drive', 'neon', 'render', 'vercel'];
    try {
      const entries = await Promise.all(providerIds.map(async (providerId) => {
        const grant = await grants.findActiveByProvider(userId, providerId);
        return {
          providerId,
          connected: Boolean(grant),
          grant: grant ? {
            id: grant.id,
            scopes: grant.scopes,
            expiresAt: grant.expiresAt,
            account: grant.externalAccountLogin ?? grant.externalAccountId,
            connectedAt: grant.updatedAt,
          } : null,
        };
      }));
      return context.json({ providers: entries }, 200);
    } catch {
      return context.json({ error: 'provider_listing_failed' }, 503);
    }
  });

  // Cloudflare and Neon use owner-supplied API credentials, verified through
  // read-only provider APIs and persisted only after envelope encryption.
  app.post('/api/v1/providers/cloudflare/connect', async (context) => {
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'provider_connection_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (typeof body.value.accountId !== 'string' || typeof body.value.apiToken !== 'string' ||
        body.value.accountId.length > 32 || body.value.apiToken.length > 4096) {
      return context.json({ error: 'invalid_cloudflare_connection_request' }, 400);
    }
    try {
      const service = new ProviderCredentialConnectionService(
        new PostgresProviderGrantRepository(connectionString),
        new EncryptedCredentialVault(new CloudflareSecretKeyring(context.env)),
      );
      const result = await service.connectCloudflare({
        userId: context.get('authenticatedUserId'),
        accountId: body.value.accountId,
        apiToken: body.value.apiToken,
      });
      return context.json({ connected: true, provider: result.providerId,
        grantId: result.grantId, resourceAccess: result.resourceAccess }, 201);
    } catch {
      return context.json({ error: 'cloudflare_connection_failed' }, 502);
    }
  });

  app.post('/api/v1/providers/neon/connect', async (context) => {
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'provider_connection_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (typeof body.value.apiKey !== 'string' || body.value.apiKey.length > 4096 ||
        (body.value.orgId !== undefined && typeof body.value.orgId !== 'string')) {
      return context.json({ error: 'invalid_neon_connection_request' }, 400);
    }
    try {
      const service = new ProviderCredentialConnectionService(
        new PostgresProviderGrantRepository(connectionString),
        new EncryptedCredentialVault(new CloudflareSecretKeyring(context.env)),
      );
      const result = await service.connectNeon({
        userId: context.get('authenticatedUserId'),
        apiKey: body.value.apiKey,
        orgId: typeof body.value.orgId === 'string' ? body.value.orgId : undefined,
      });
      return context.json({ connected: true, provider: result.providerId,
        grantId: result.grantId, resourceAccess: result.resourceAccess }, 201);
    } catch {
      return context.json({ error: 'neon_connection_failed' }, 502);
    }
  });

  app.post('/api/v1/providers/render/connect', async (context) => {
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'provider_connection_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (typeof body.value.apiKey !== 'string' || body.value.apiKey.length > 4096) {
      return context.json({ error: 'invalid_render_connection_request' }, 400);
    }
    try {
      const service = new ProviderCredentialConnectionService(
        new PostgresProviderGrantRepository(connectionString),
        new EncryptedCredentialVault(new CloudflareSecretKeyring(context.env)),
      );
      const result = await service.connectRender({
        userId: context.get('authenticatedUserId'),
        apiKey: body.value.apiKey,
      });
      return context.json({ connected: true, provider: result.providerId,
        grantId: result.grantId, resourceAccess: result.resourceAccess }, 201);
    } catch {
      return context.json({ error: 'render_connection_failed' }, 502);
    }
  });

  app.post('/api/v1/providers/vercel/connect', async (context) => {
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'provider_connection_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (typeof body.value.accessToken !== 'string' || body.value.accessToken.length > 4096 ||
        (body.value.teamId !== undefined && typeof body.value.teamId !== 'string')) {
      return context.json({ error: 'invalid_vercel_connection_request' }, 400);
    }
    try {
      const service = new ProviderCredentialConnectionService(
        new PostgresProviderGrantRepository(connectionString),
        new EncryptedCredentialVault(new CloudflareSecretKeyring(context.env)),
      );
      const result = await service.connectVercel({
        userId: context.get('authenticatedUserId'),
        accessToken: body.value.accessToken,
        teamId: typeof body.value.teamId === 'string' ? body.value.teamId : undefined,
      });
      return context.json({ connected: true, provider: result.providerId,
        grantId: result.grantId, resourceAccess: result.resourceAccess }, 201);
    } catch {
      return context.json({ error: 'vercel_connection_failed' }, 502);
    }
  });

  app.post('/api/v1/providers/execute', async (context) => {
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'provider_execution_unavailable' }, 503);
    const idempotencyKey = context.req.header('Idempotency-Key') ?? '';
    if (!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
      return context.json({ error: 'valid_idempotency_key_required' }, 400);
    }
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    const capabilityId = typeof body.value.capabilityId === 'string' ? body.value.capabilityId : '';
    const version = body.value.version;
    if (!Number.isInteger(version) || typeof body.value.payload !== 'object' ||
        body.value.payload === null || Array.isArray(body.value.payload)) {
      return context.json({ error: 'invalid_provider_execution_request' }, 400);
    }

    const userId = context.get('authenticatedUserId');
    let capability;
    try {
      capability = READ_CAPABILITIES.resolve(capabilityId, Number(version));
    } catch {
      return context.json({ error: 'unknown_capability' }, 400);
    }
    const grantRepository = new PostgresProviderGrantRepository(connectionString);
    const grantRecord = await grantRepository.findActiveByProvider(userId, capability.providerId)
      .catch(() => null);
    if (!grantRecord) return context.json({ error: 'provider_not_connected' }, 403);

    const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(context.env));
    const credentials = new PostgresVaultCredentialResolver(grantRepository, vault);
    const adapters = {
      github: new GitHubUserReadAdapter(credentials),
      cloudflare: new CloudflarePagesReadAdapter(credentials),
      'google-drive': new GoogleDriveReadAdapter(credentials),
      neon: new NeonManagementReadAdapter(credentials),
      render: new RenderServicesReadAdapter(credentials),
      vercel: new VercelProjectsReadAdapter(credentials),
    } as const;
    const adapter = adapters[capability.providerId];
    if (!adapter) return context.json({ error: 'provider_not_supported_for_execution' }, 400);

    const grant = {
      userId: grantRecord.userId, providerId: grantRecord.providerId,
      scopes: grantRecord.scopes, connected: grantRecord.status === 'active',
      expiresAt: grantRecord.expiresAt ?? undefined,
    };
    const idempotency = {
      userId, providerId: capability.providerId, capabilityId: capability.id,
      key: idempotencyKey,
      requestHash: await requestDigest({ capabilityId, version, payload: body.value.payload }),
    };
    const result = await executeCapability({
      userId, capability, grants: [grant], approvalGranted: body.value.approvalGranted === true,
      payload: body.value.payload, idempotency, adapter,
      ledger: new PostgresIdempotencyLedger(connectionString),
      audit: new PostgresProviderExecutionAudit(connectionString),
    });
    if (result.status === 'succeeded') {
      return context.json({ status: result.status, result: result.result, replayed: result.replayed }, 200);
    }
    if (result.status === 'pending') return context.json({ status: result.status, code: result.code }, 202);
    return context.json({ status: result.status, code: result.code },
      result.code === 'capability_not_authorized' ? 403 : 409);
  });

  app.post('/api/v1/security-gates/dispatch', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const repository = env.GHOST_GITHUB_REPOSITORY;
    const workflowId = Number(env.GITHUB_SECURITY_GATE_WORKFLOW_ID);
    if (!connectionString || !repository || !Number.isSafeInteger(workflowId) || workflowId <= 0 ||
        !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ) {
      return context.json({ error: 'security_gate_unavailable' }, 503);
    }
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    const commitSha = typeof body.value.commitSha === 'string' ? body.value.commitSha.toLowerCase() : '';
    const idempotencyKey = typeof body.value.idempotencyKey === 'string' ? body.value.idempotencyKey : '';
    if (body.value.confirm !== true) return context.json({ error: 'explicit_approval_required' }, 400);
    if (!/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(commitSha) ||
        !/^[A-Za-z0-9_-]{16,80}$/.test(idempotencyKey)) {
      return context.json({ error: 'invalid_security_gate_request' }, 400);
    }

    const userId = context.get('authenticatedUserId');
    const gateRuns = new PostgresSecurityGateRepository(connectionString);
    let run;
    let dispatchLease: string | null = null;
    let tokenForCleanup: string | null = null;
    const dispatchDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(userId + ':' + idempotencyKey));
    const dispatchSuffix = Array.from(new Uint8Array(dispatchDigest).slice(0, 16))
      .map((value) => value.toString(16).padStart(2, '0')).join('');
    const dispatchRef = 'ghost-security-gate-' + dispatchSuffix;
    try {
      run = await gateRuns.createDispatch({
        userId, idempotencyKey, repository, workflowId, dispatchRef, headSha: commitSha,
      });
      if (run.status === 'dispatched' || run.status === 'requested' || run.status === 'verified') {
        return context.json({ accepted: true, gateRun: { id: run.id, status: run.status, headSha: run.headSha } }, 200);
      }
      if (run.status === 'dispatch_failed') return context.json({ error: 'dispatch_previously_failed', gateRunId: run.id }, 409);
      dispatchLease = await gateRuns.acquireDispatchLease(userId, run.id);
      if (!dispatchLease) return context.json({ error: 'security_gate_dispatch_already_running' }, 409);

      const token = await new GitHubAppInstallationTokenProvider(env).getToken();
      tokenForCleanup = token;
      const [owner, name] = repository.split('/');
      const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name);
      const commitResponse = await fetch(apiBase + '/commits/' + encodeURIComponent(commitSha), {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        redirect: 'error',
      });
      if (!commitResponse.ok) throw new Error('Requested commit is not available in the configured repository.');
      const commit = await commitResponse.json() as { sha?: unknown };
      if (typeof commit.sha !== 'string' || commit.sha.toLowerCase() !== commitSha) {
        throw new Error('GitHub returned a different commit than the approved SHA.');
      }
      const refResponse = await fetch(apiBase + '/git/refs', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: 'refs/heads/' + dispatchRef, sha: commitSha }),
        redirect: 'error',
      });
      if (!refResponse.ok) {
        const existingRef = await fetch(apiBase + '/git/ref/heads/' + dispatchRef, {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28' },
          redirect: 'error',
        });
        if (!existingRef.ok) throw new Error('Could not create the exact-SHA security gate ref.');
        const refData = await existingRef.json() as { object?: { sha?: unknown } };
        if (typeof refData.object?.sha !== 'string' || refData.object.sha.toLowerCase() !== commitSha) {
          throw new Error('Existing security gate ref points to a different commit.');
        }
      }
      const dispatchResponse = await fetch(apiBase + '/actions/workflows/' + workflowId + '/dispatches', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: dispatchRef, inputs: { commit_sha: commitSha, gate_id: run.id } }),
        redirect: 'error',
      });
      if (!dispatchResponse.ok) throw new Error('GitHub Actions workflow dispatch failed.');
      if (!await gateRuns.markDispatch(userId, run.id, dispatchLease, true)) {
        throw new Error('Security gate dispatch lease was lost before commit.');
      }
      return context.json({ accepted: true, gateRun: { id: run.id, status: 'dispatched', headSha: commitSha } }, 202);
    } catch {
      if (run?.id && dispatchLease) {
        await gateRuns.markDispatch(userId, run.id, dispatchLease, false).catch(() => false);
        if (tokenForCleanup) {
          const [owner, name] = repository.split('/');
          await fetch('https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) +
            '/git/refs/heads/' + dispatchRef, {
            method: 'DELETE', headers: { Authorization: 'Bearer ' + tokenForCleanup,
              Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, redirect: 'error',
          }).catch(() => undefined);
        }
      }
      return context.json({ error: 'security_gate_dispatch_failed' }, 502);
    }
  });

  app.post('/webhooks/github/actions', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const webhookSecret = env.GITHUB_WEBHOOK_SECRET;
    if (!connectionString || !webhookSecret) return context.json({ error: 'webhook_unavailable' }, 503);
    const rawBody = await context.req.text();
    const signature = context.req.header('x-hub-signature-256') ?? '';
    if (!await verifyGitHubWebhookSignature({ rawBody, signature, secret: webhookSecret })) {
      return context.json({ error: 'invalid_webhook_signature' }, 401);
    }

    let payload: {
      action?: unknown;
      repository?: { full_name?: unknown };
      workflow_run?: { id?: unknown; workflow_id?: unknown; head_sha?: unknown; event?: unknown; status?: unknown; conclusion?: unknown };
    };
    try { payload = JSON.parse(rawBody) as typeof payload; }
    catch { return context.json({ error: 'invalid_webhook_payload' }, 400); }

    const eventName = context.req.header('x-github-event') ?? '';
    const repository = payload.repository?.full_name;
    const workflow = payload.workflow_run;
    if (eventName !== 'workflow_run' || typeof repository !== 'string' ||
        typeof workflow?.id !== 'number' || !Number.isSafeInteger(workflow.id) ||
        typeof workflow.workflow_id !== 'number' || !Number.isSafeInteger(workflow.workflow_id) ||
        typeof workflow.head_sha !== 'string' || !/^[a-f0-9]{40}([a-f0-9]{24})?$/i.test(workflow.head_sha) ||
        workflow.event !== 'workflow_dispatch') {
      return context.json({ error: 'unmatched_workflow_event' }, 400);
    }

    const gateRuns = new PostgresSecurityGateRepository(connectionString);
    const bound = await gateRuns.bindRunFromWebhook({
      repository, workflowId: workflow.workflow_id, headSha: workflow.head_sha,
      runId: workflow.id,
    }).catch(() => null);
    if (!bound) return context.json({ error: 'no_matching_expected_run' }, 404);
    if (payload.action !== 'completed') {
      return context.json({ accepted: true, status: 'run_correlated' }, 202);
    }

    const expected = {
      repository: bound.repository, workflowId: bound.workflowId,
      runId: bound.runId!, headSha: bound.headSha, event: bound.eventName,
    };
    const webhook = await verifyGitHubActionsWebhook({
      rawBody, signature, eventName, secret: webhookSecret, expected,
    });
    if (!webhook.ok && webhook.reason !== 'run_not_successful') {
      await gateRuns.recordVerification(workflow.id, false, 'failure', webhook.reason).catch(() => false);
      return context.json({ verified: false, reason: webhook.reason }, 202);
    }

    try {
      const token = await new GitHubAppInstallationTokenProvider(env).getToken();
      const api = await verifyGitHubActionsRunWithApi({ expected, token });
      if (!api.ok && api.reason === 'github_api_unavailable') {
        return context.json({ verified: false, reason: api.reason }, 503);
      }

      const success = webhook.ok && api.ok;
      const confirmedFailure = !webhook.ok && webhook.reason === 'run_not_successful' &&
        !api.ok && api.reason === 'run_not_successful';
      const reason = success ? 'verified' : confirmedFailure ? 'run_not_successful' : 'webhook_api_disagreement';
      await gateRuns.recordVerification(workflow.id, success, success ? 'success' : 'failure',
        success ? 'verified' : reason);

      if (success || confirmedFailure) {
        await fetch('https://api.github.com/repos/' + encodeURIComponent(bound.repository.split('/')[0]) +
          '/' + encodeURIComponent(bound.repository.split('/')[1]) + '/git/refs/heads/' + bound.dispatchRef, {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28' },
          redirect: 'error',
        }).catch(() => undefined);
      }
      return context.json({ verified: success, reason }, success ? 200 : 202);
    } catch {
      return context.json({ verified: false, reason: 'github_api_unavailable' }, 503);
    }
  });

  app.post('/api/v1/providers/google-drive/connect', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const clientId = env.GOOGLE_OAUTH_CLIENT_ID;
    const controlPlaneOrigin = env.CONTROL_PLANE_ORIGIN;
    if (!connectionString || !clientId || !controlPlaneOrigin) {
      return context.json({ error: 'google_drive_oauth_unavailable' }, 503);
    }
    let callbackUri: string;
    try {
      const origin = new URL(controlPlaneOrigin);
      if (origin.protocol !== 'https:' || origin.username || origin.password ||
          origin.pathname !== '/' || origin.search || origin.hash) {
        return context.json({ error: 'google_drive_oauth_unavailable' }, 503);
      }
      callbackUri = new URL('/oauth/google-drive/callback', origin).toString();
    } catch {
      return context.json({ error: 'google_drive_oauth_unavailable' }, 503);
    }
    const userId = context.get('authenticatedUserId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    let grantId: string | null = null;
    try {
      const grant = await grants.createPending(userId, 'google-drive', ['https://www.googleapis.com/auth/drive.file']);
      grantId = grant.id;
      const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
      const stateStore = new PostgresOAuthStateStore(connectionString, vault);
      const pkce = new OAuthPkceService(stateStore);
      const result = await pkce.begin({
        userId, providerId: 'google-drive', grantId,
        config: {
          authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
          clientId, redirectUri: callbackUri, allowedRedirectUris: [callbackUri],
          scopes: ['https://www.googleapis.com/auth/drive.file'],
          authorizationParams: { access_type: 'offline', prompt: 'consent' },
        },
      });
      return context.json({ authorizationUrl: result.authorizationUrl }, 200);
    } catch {
      if (grantId) await grants.revoke(userId, grantId).catch(() => false);
      return context.json({ error: 'google_drive_oauth_start_failed' }, 503);
    }
  });

  app.get('/oauth/google-drive/callback', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const clientId = env.GOOGLE_OAUTH_CLIENT_ID;
    const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET;
    const controlPlaneOrigin = env.CONTROL_PLANE_ORIGIN;
    const state = context.req.query('state') ?? '';
    const code = context.req.query('code') ?? '';
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(state)) return context.json({ error: 'invalid_oauth_state' }, 400);
    if (!connectionString || !clientId || !clientSecret || !controlPlaneOrigin) {
      return context.json({ error: 'google_drive_oauth_unavailable' }, 503);
    }
    let callbackUri: string;
    try {
      const origin = new URL(controlPlaneOrigin);
      if (origin.protocol !== 'https:' || origin.username || origin.password ||
          origin.pathname !== '/' || origin.search || origin.hash) {
        return context.json({ error: 'google_drive_oauth_unavailable' }, 503);
      }
      callbackUri = new URL('/oauth/google-drive/callback', origin).toString();
    } catch {
      return context.json({ error: 'google_drive_oauth_unavailable' }, 503);
    }
    const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
    const pkce = new OAuthPkceService(new PostgresOAuthStateStore(connectionString, vault));
    const grants = new PostgresProviderGrantRepository(connectionString);
    let pending;
    try { pending = await pkce.consume(state); }
    catch { return context.json({ error: 'oauth_callback_rejected' }, 400); }
    if (!pending || pending.providerId !== 'google-drive' || pending.redirectUri !== callbackUri) {
      return context.json({ error: 'oauth_callback_rejected' }, 400);
    }
    if (context.req.query('error') || !code || code.length > 2048) {
      await grants.revoke(pending.userId, pending.grantId).catch(() => false);
      return context.json({ error: 'google_drive_authorization_denied' }, 400);
    }
    try {
      const tokens = await new GoogleOAuthClient().exchangeCode({
        clientId, clientSecret, code, codeVerifier: pending.codeVerifier, redirectUri: pending.redirectUri,
      });
      if (!tokens.scopes.includes('https://www.googleapis.com/auth/drive.file') || !tokens.refreshToken) {
        throw new Error('Google did not grant the required Drive file scope and offline refresh token.');
      }
      const contextInfo = { userId: pending.userId, providerId: 'google-drive' as const, grantId: pending.grantId };
      const accessToken = await vault.encrypt(contextInfo, tokens.accessToken);
      const refreshToken = await vault.encrypt(contextInfo, tokens.refreshToken);
      const grant = await grants.activateWithCredentials({
        userId: pending.userId, grantId: pending.grantId,
        expiresAt: tokens.accessTokenExpiresAt, accessToken, refreshToken,
      });
      const returnUrl = providerCallbackRedirect(env, 'google-drive');
      if (returnUrl) return context.redirect(returnUrl, 302);
      return context.json({
        connected: true, provider: 'google-drive',
        grant: { id: grant.id, scopes: grant.scopes, expiresAt: grant.expiresAt },
      }, 200);
    } catch {
      await grants.revoke(pending.userId, pending.grantId).catch(() => false);
      return context.json({ error: 'google_drive_oauth_exchange_failed' }, 400);
    }
  });

  app.post('/api/v1/providers/google-drive/:grantId/disconnect', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'database_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (body.value.confirm !== true) return context.json({ error: 'explicit_confirmation_required' }, 400);
    const userId = context.get('authenticatedUserId');
    const grantId = context.req.param('grantId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    try {
      const grant = await grants.get(userId, grantId);
      if (!grant || grant.providerId !== 'google-drive') return context.json({ error: 'grant_not_found' }, 404);
      const refreshEnvelope = await grants.getCredential(userId, grantId, 'refresh_token');
      const accessEnvelope = refreshEnvelope ? null : await grants.getCredential(userId, grantId, 'access_token');
      const envelope = refreshEnvelope ?? accessEnvelope;
      if (envelope) {
        const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
        const token = await vault.decrypt({ userId, providerId: 'google-drive', grantId }, envelope);
        await new GoogleOAuthClient().revokeToken(token);
      }
      const revoked = await grants.revoke(userId, grantId);
      return context.json({ disconnected: revoked || grant.status === 'revoked', provider: 'google-drive' }, 200);
    } catch {
      return context.json({ error: 'google_drive_disconnect_failed' }, 502);
    }
  });

  app.post('/api/v1/providers/google-drive/:grantId/refresh', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const clientId = env.GOOGLE_OAUTH_CLIENT_ID;
    const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!connectionString || !clientId || !clientSecret) {
      return context.json({ error: 'google_drive_refresh_unavailable' }, 503);
    }
    const userId = context.get('authenticatedUserId');
    const grantId = context.req.param('grantId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    let lease: { lockToken: string; refreshToken: import('../security/credential-vault').EncryptedCredential } | null = null;
    try {
      lease = await grants.acquireRefreshLease(userId, grantId);
      if (!lease) return context.json({ error: 'refresh_unavailable_or_already_running' }, 409);
      const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
      const refreshToken = await vault.decrypt({ userId, providerId: 'google-drive', grantId }, lease.refreshToken);
      const tokens = await new GoogleOAuthClient().refreshAccessToken({ clientId, clientSecret, refreshToken });
      const nextRefreshToken = tokens.refreshToken ?? refreshToken;
      const accessEnvelope = await vault.encrypt({ userId, providerId: 'google-drive', grantId }, tokens.accessToken);
      const refreshEnvelope = await vault.encrypt({ userId, providerId: 'google-drive', grantId }, nextRefreshToken);
      const grant = await grants.completeRefresh({
        userId, grantId, lockToken: lease.lockToken, expiresAt: tokens.accessTokenExpiresAt,
        accessToken: accessEnvelope, refreshToken: refreshEnvelope,
      });
      return context.json({ refreshed: true, provider: 'google-drive',
        grant: { id: grant.id, scopes: grant.scopes, expiresAt: grant.expiresAt } }, 200);
    } catch {
      if (lease) await grants.releaseRefreshLease(userId, grantId, lease.lockToken).catch(() => false);
      return context.json({ error: 'google_drive_refresh_failed' }, 502);
    }
  });

  app.post('/api/v1/backups/google-drive', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'database_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (body.value.confirm !== true) return context.json({ error: 'explicit_confirmation_required' }, 400);
    if (Object.keys(body.value).some((key) => !['confirm', 'grantId'].includes(key))) {
      return context.json({ error: 'unsupported_backup_input' }, 400);
    }
    const grantId = typeof body.value.grantId === 'string' ? body.value.grantId : '';
    if (!grantId) return context.json({ error: 'invalid_backup_request' }, 400);

    const userId = context.get('authenticatedUserId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    try {
      const grant = await grants.get(userId, grantId);
      if (!grant || grant.providerId !== 'google-drive' || grant.status !== 'active') {
        return context.json({ error: 'google_drive_grant_not_found' }, 404);
      }
      if (!grant.scopes.includes('https://www.googleapis.com/auth/drive.file')) {
        return context.json({ error: 'google_drive_scope_missing' }, 403);
      }
      const envelope = await grants.getCredential(userId, grantId, 'access_token');
      if (!envelope) return context.json({ error: 'google_drive_token_expired_refresh_required' }, 409);
      const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
      const accessToken = await vault.decrypt({ userId, providerId: 'google-drive', grantId }, envelope);
      const snapshot = await new PostgresCloudMeshBackupRepository(connectionString).exportUserSnapshot(userId);
      const result = await new GoogleDriveBackupClient().saveVersionedSnapshot(accessToken, snapshot, 5);
      return context.json({
        backedUp: true,
        file: { fileId: result.fileId, fileName: result.fileName, modifiedTime: result.modifiedTime },
        retention: { retainedCount: result.retainedCount, pruned: result.retentionPruned },
        exported: {
          tasks: snapshot.datasets.tasks.length,
          taskEvents: snapshot.datasets.taskEvents.length,
          securityGateRuns: snapshot.datasets.securityGateRuns.length,
          executionAuditEvents: snapshot.datasets.executionAuditEvents.length,
        },
        excluded: ['provider_grants', 'encrypted_credentials', 'oauth_pending_states', 'idempotency_records'],
      }, 200);
    } catch {
      return context.json({ error: 'google_drive_backup_failed' }, 502);
    }
  });

  app.post('/api/v1/backups/google-drive/validate', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'database_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (body.value.confirm !== true) return context.json({ error: 'explicit_confirmation_required' }, 400);
    if (Object.keys(body.value).some((key) => !['confirm', 'grantId', 'fileId'].includes(key))) {
      return context.json({ error: 'unsupported_restore_validation_input' }, 400);
    }
    const grantId = typeof body.value.grantId === 'string' ? body.value.grantId : '';
    const fileId = typeof body.value.fileId === 'string' ? body.value.fileId : '';
    if (!grantId || !fileId) return context.json({ error: 'invalid_restore_validation_request' }, 400);

    const userId = context.get('authenticatedUserId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    try {
      const grant = await grants.get(userId, grantId);
      if (!grant || grant.providerId !== 'google-drive' || grant.status !== 'active') {
        return context.json({ error: 'google_drive_grant_not_found' }, 404);
      }
      if (!grant.scopes.includes('https://www.googleapis.com/auth/drive.file')) {
        return context.json({ error: 'google_drive_scope_missing' }, 403);
      }
      const envelope = await grants.getCredential(userId, grantId, 'access_token');
      if (!envelope) return context.json({ error: 'google_drive_token_expired_refresh_required' }, 409);
      const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
      const accessToken = await vault.decrypt({ userId, providerId: 'google-drive', grantId }, envelope);
      let snapshot: unknown;
      try {
        snapshot = await new GoogleDriveBackupClient().readOwnedSnapshot(accessToken, fileId, userId);
      } catch {
        return context.json({ error: 'google_drive_backup_read_failed' }, 502);
      }
      try {
        const validation = validateCloudMeshBackupSnapshot(snapshot, userId);
        return context.json({
          validated: true,
          restoreAvailable: false,
          validation,
          note: 'Snapshot structure and owner binding are valid. Database restore is not enabled by this endpoint.',
        }, 200);
      } catch {
        return context.json({ error: 'backup_snapshot_invalid' }, 422);
      }
    } catch {
      return context.json({ error: 'google_drive_restore_validation_failed' }, 502);
    }
  });

  app.post('/api/v1/providers/github/connect', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const clientId = env.GITHUB_OAUTH_CLIENT_ID;
    const controlPlaneOrigin = env.CONTROL_PLANE_ORIGIN;
    if (!connectionString || !clientId || !controlPlaneOrigin) {
      return context.json({ error: 'github_oauth_unavailable' }, 503);
    }

    let callbackUri: string;
    try {
      const origin = new URL(controlPlaneOrigin);
      if (origin.protocol !== 'https:' || origin.username || origin.password ||
          origin.pathname !== '/' || origin.search || origin.hash) {
        return context.json({ error: 'github_oauth_unavailable' }, 503);
      }
      callbackUri = new URL('/oauth/github/callback', origin).toString();
    } catch {
      return context.json({ error: 'github_oauth_unavailable' }, 503);
    }

    const userId = context.get('authenticatedUserId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    let grantId: string | null = null;
    try {
      const grant = await grants.createPending(userId, 'github', ['read:user']);
      grantId = grant.id;
      const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
      const stateStore = new PostgresOAuthStateStore(connectionString, vault);
      const pkce = new OAuthPkceService(stateStore);
      const result = await pkce.begin({
        userId,
        providerId: 'github',
        grantId,
        config: {
          authorizationEndpoint: 'https://github.com/login/oauth/authorize',
          clientId,
          redirectUri: callbackUri,
          allowedRedirectUris: [callbackUri],
          scopes: ['read:user'],
        },
      });
      return context.json({ authorizationUrl: result.authorizationUrl }, 200);
    } catch {
      if (grantId) await grants.revoke(userId, grantId).catch(() => false);
      return context.json({ error: 'github_oauth_start_failed' }, 503);
    }
  });

  app.get('/oauth/github/callback', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const clientId = env.GITHUB_OAUTH_CLIENT_ID;
    const clientSecret = env.GITHUB_OAUTH_CLIENT_SECRET;
    const controlPlaneOrigin = env.CONTROL_PLANE_ORIGIN;
    const state = context.req.query('state') ?? '';
    const code = context.req.query('code') ?? '';
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(state)) return context.json({ error: 'invalid_oauth_state' }, 400);
    if (!connectionString || !clientId || !clientSecret || !controlPlaneOrigin) {
      return context.json({ error: 'github_oauth_unavailable' }, 503);
    }

    let callbackUri: string;
    try {
      const origin = new URL(controlPlaneOrigin);
      if (origin.protocol !== 'https:' || origin.username || origin.password ||
          origin.pathname !== '/' || origin.search || origin.hash) {
        return context.json({ error: 'github_oauth_unavailable' }, 503);
      }
      callbackUri = new URL('/oauth/github/callback', origin).toString();
    } catch {
      return context.json({ error: 'github_oauth_unavailable' }, 503);
    }

    const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
    const stateStore = new PostgresOAuthStateStore(connectionString, vault);
    const pkce = new OAuthPkceService(stateStore);
    const grants = new PostgresProviderGrantRepository(connectionString);
    let pending;
    try {
      pending = await pkce.consume(state);
    } catch {
      return context.json({ error: 'oauth_callback_rejected' }, 400);
    }
    if (!pending || pending.providerId !== 'github' || pending.redirectUri !== callbackUri) {
      return context.json({ error: 'oauth_callback_rejected' }, 400);
    }

    if (context.req.query('error') || !code || code.length > 2048) {
      await grants.revoke(pending.userId, pending.grantId).catch(() => false);
      return context.json({ error: 'github_authorization_denied' }, 400);
    }

    try {
      const github = new GitHubOAuthClient();
      const tokens = await github.exchangeCode({
        clientId,
        clientSecret,
        code,
        codeVerifier: pending.codeVerifier,
        redirectUri: pending.redirectUri,
      });
      if (!tokens.scopes.includes('read:user')) throw new Error('GitHub did not grant the required read:user scope.');
      const identity = await github.getAccountIdentity(tokens.accessToken);
      const accessToken = await vault.encrypt(
        { userId: pending.userId, providerId: 'github', grantId: pending.grantId },
        tokens.accessToken,
      );
      const refreshToken = tokens.refreshToken
        ? await vault.encrypt(
            { userId: pending.userId, providerId: 'github', grantId: pending.grantId },
            tokens.refreshToken,
          )
        : undefined;
      const grant = await grants.activateWithCredentials({
        userId: pending.userId,
        grantId: pending.grantId,
        expiresAt: tokens.accessTokenExpiresAt,
        accessToken,
        ...(refreshToken ? { refreshToken } : {}),
        externalAccountId: String(identity.id),
        externalAccountLogin: identity.login,
      });
      const returnUrl = providerCallbackRedirect(env, 'github');
      if (returnUrl) return context.redirect(returnUrl, 302);
      return context.json({
        connected: true, provider: 'github',
        account: { id: identity.id, login: identity.login },
        grant: { id: grant.id, scopes: grant.scopes, expiresAt: grant.expiresAt },
      }, 200);
    } catch {
      await grants.revoke(pending.userId, pending.grantId).catch(() => false);
      return context.json({ error: 'github_oauth_exchange_failed' }, 400);
    }
  });

  app.post('/api/v1/providers/github/:grantId/refresh', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const clientId = env.GITHUB_OAUTH_CLIENT_ID;
    const clientSecret = env.GITHUB_OAUTH_CLIENT_SECRET;
    if (!connectionString || !clientId || !clientSecret) {
      return context.json({ error: 'github_refresh_unavailable' }, 503);
    }

    const userId = context.get('authenticatedUserId');
    const grantId = context.req.param('grantId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    let lease: { lockToken: string; refreshToken: import('../security/credential-vault').EncryptedCredential } | null = null;
    try {
      lease = await grants.acquireRefreshLease(userId, grantId);
      if (!lease) return context.json({ error: 'refresh_unavailable_or_already_running' }, 409);
      const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
      const refreshToken = await vault.decrypt(
        { userId, providerId: 'github', grantId },
        lease.refreshToken,
      );
      const github = new GitHubOAuthClient();
      const tokens = await github.refreshAccessToken({ clientId, clientSecret, refreshToken });
      if (!tokens.scopes.includes('read:user')) throw new Error('GitHub refresh did not preserve required read:user scope.');
      const identity = await github.getAccountIdentity(tokens.accessToken);
      const accessEnvelope = await vault.encrypt(
        { userId, providerId: 'github', grantId },
        tokens.accessToken,
      );
      const refreshEnvelope = await vault.encrypt(
        { userId, providerId: 'github', grantId },
        tokens.refreshToken!,
      );
      const grant = await grants.completeRefresh({
        userId,
        grantId,
        lockToken: lease.lockToken,
        expiresAt: tokens.accessTokenExpiresAt,
        accessToken: accessEnvelope,
        refreshToken: refreshEnvelope,
        externalAccountId: String(identity.id),
        externalAccountLogin: identity.login,
      });
      return context.json({
        refreshed: true,
        provider: 'github',
        account: { id: identity.id, login: identity.login },
        grant: { id: grant.id, scopes: grant.scopes, expiresAt: grant.expiresAt },
      }, 200);
    } catch {
      if (lease) await grants.releaseRefreshLease(userId, grantId, lease.lockToken).catch(() => false);
      return context.json({ error: 'github_refresh_failed' }, 502);
    }
  });

  app.post('/api/v1/providers/github/:grantId/disconnect', async (context) => {
    const env = context.env ?? {};
    const connectionString = env.HYPERDRIVE?.connectionString;
    const clientId = env.GITHUB_OAUTH_CLIENT_ID;
    const clientSecret = env.GITHUB_OAUTH_CLIENT_SECRET;
    if (!connectionString) return context.json({ error: 'database_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (body.value.confirm !== true) return context.json({ error: 'explicit_confirmation_required' }, 400);
    const userId = context.get('authenticatedUserId');
    const grantId = context.req.param('grantId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    try {
      const grant = await grants.get(userId, grantId);
      if (!grant || grant.providerId !== 'github') return context.json({ error: 'grant_not_found' }, 404);
      const vault = new EncryptedCredentialVault(new CloudflareSecretKeyring(env));
      const credentialContext = { userId, providerId: 'github' as const, grantId };
      const accessEnvelope = await grants.getCredential(userId, grantId, 'access_token');
      const refreshEnvelope = accessEnvelope ? null : await grants.getCredential(userId, grantId, 'refresh_token');
      if (accessEnvelope || refreshEnvelope) {
        if (!clientId || !clientSecret) return context.json({ error: 'github_revocation_unavailable' }, 503);
        let accessToken: string;
        if (accessEnvelope) {
          accessToken = await vault.decrypt(credentialContext, accessEnvelope);
        } else {
          const oldRefreshToken = await vault.decrypt(credentialContext, refreshEnvelope!);
          const refreshed = await new GitHubOAuthClient().refreshAccessToken({
            clientId, clientSecret, refreshToken: oldRefreshToken,
          });
          accessToken = refreshed.accessToken;
        }
        await new GitHubOAuthClient().revokeGrant({ clientId, clientSecret, accessToken });
      }
      const revoked = await grants.revoke(userId, grantId);
      return context.json({ disconnected: revoked || grant.status === 'revoked', provider: 'github' }, 200);
    } catch {
      // Keep the local grant active if remote revocation failed; the user can safely retry.
      return context.json({ error: 'github_disconnect_failed' }, 502);
    }
  });

  // Cloudflare and Neon API keys are unlinked locally. Revoke the original key
  // in its provider dashboard as well; the provider key itself is not remotely revoked here.
  app.post('/api/v1/providers/:providerId/:grantId/disconnect', async (context) => {
    const providerId = context.req.param('providerId');
    if (providerId !== 'cloudflare' && providerId !== 'neon' && providerId !== 'render' && providerId !== 'vercel') {
      return context.json({ error: 'unsupported_provider_disconnect' }, 404);
    }
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return context.json({ error: 'database_unavailable' }, 503);
    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (body.value.confirm !== true) {
      return context.json({ error: 'explicit_confirmation_required' }, 400);
    }
    const userId = context.get('authenticatedUserId');
    const grantId = context.req.param('grantId');
    const grants = new PostgresProviderGrantRepository(connectionString);
    try {
      const grant = await grants.get(userId, grantId);
      if (!grant || grant.providerId !== providerId) {
        return context.json({ error: 'grant_not_found' }, 404);
      }
      const revoked = await grants.revoke(userId, grantId);
      return context.json({
        disconnected: revoked || grant.status === 'revoked',
        provider: providerId,
        localCredentialRemoved: revoked,
        providerTokenRevocationRequired: true,
      }, 200);
    } catch {
      return context.json({ error: 'provider_disconnect_failed' }, 503);
    }
  });

  app.post('/api/v1/tasks', async (context) => {
    const repository = getTaskRepository(context);
    if (!repository) return context.json({ error: 'database_unavailable' }, 503);

    const body = await readJsonBody(context);
    if (!body.ok) return body.response;

    const goal = body.value.goal;
    const providerId = body.value.providerId;
    const capabilityId = body.value.capabilityId;

    if (typeof goal !== 'string' || !goal.trim() || goal.length > 4_000) {
      return context.json({ error: 'invalid_goal' }, 400);
    }
    if (providerId !== undefined && (typeof providerId !== 'string' || !PROVIDERS.has(providerId as CloudMeshProviderId))) {
      return context.json({ error: 'invalid_provider' }, 400);
    }
    if (capabilityId !== undefined && (typeof capabilityId !== 'string' || capabilityId.length > 256)) {
      return context.json({ error: 'invalid_capability' }, 400);
    }

    try {
      const task = await repository.createTask({
        userId: context.get('authenticatedUserId'),
        goal,
        ...(providerId ? { providerId: providerId as CloudMeshProviderId } : {}),
        ...(capabilityId ? { capabilityId } : {}),
      });
      return context.json({ task }, 201);
    } catch {
      return context.json({ error: 'task_creation_failed' }, 500);
    }
  });

  app.get('/api/v1/tasks/:taskId', async (context) => {
    const repository = getTaskRepository(context);
    if (!repository) return context.json({ error: 'database_unavailable' }, 503);

    try {
      const task = await repository.getTask(
        context.get('authenticatedUserId'),
        context.req.param('taskId'),
      );
      if (!task) return context.json({ error: 'task_not_found' }, 404);
      return context.json({ task });
    } catch {
      return context.json({ error: 'task_lookup_failed' }, 500);
    }
  });

  app.post('/api/v1/tasks/:taskId/submit-for-approval', async (context) => {
    const repository = getTaskRepository(context);
    if (!repository) return context.json({ error: 'database_unavailable' }, 503);

    try {
      const task = await repository.transitionTask({
        userId: context.get('authenticatedUserId'),
        taskId: context.req.param('taskId'),
        nextStatus: 'awaiting_approval',
      });
      return context.json({ task });
    } catch {
      return context.json({ error: 'task_transition_rejected' }, 409);
    }
  });

  app.post('/api/v1/tasks/:taskId/approve', async (context) => {
    const repository = getTaskRepository(context);
    if (!repository) return context.json({ error: 'database_unavailable' }, 503);

    const body = await readJsonBody(context);
    if (!body.ok) return body.response;
    if (body.value.confirm !== true) {
      return context.json({ error: 'explicit_approval_required' }, 400);
    }

    try {
      const task = await repository.transitionTask({
        userId: context.get('authenticatedUserId'),
        taskId: context.req.param('taskId'),
        nextStatus: 'approved',
        approvalGranted: true,
        metadata: { approvalSource: 'explicit-user-action' },
      });
      return context.json({ task });
    } catch {
      return context.json({ error: 'task_approval_rejected' }, 409);
    }
  });

  app.notFound((context) =>
    context.json({ error: 'not_found' }, 404),
  );

  app.onError((error, context) => {
    // Do not log request bodies, headers, cookies, or provider credentials.
    void error;
    return context.json({ error: 'internal_error' }, 500);
  });

  return app;
}

export const controlPlaneApp = createControlPlaneApp();
