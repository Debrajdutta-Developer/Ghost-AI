import { createHmac, randomUUID } from 'node:crypto';
import type { ServerConfig } from '../config/server-config.ts';
import type { TrustedPrincipal } from '../ai/orchestrator.ts';

export interface InstitutionalAuditEvent {
  eventId: string;
  occurredAt: string;
  action: 'cybersecurity_access';
  outcome: 'allowed' | 'denied' | 'unavailable';
  subjectId?: string;
  tenantId?: string;
  reasonCode: string;
}

export type AuditSink = (event: InstitutionalAuditEvent) => void | Promise<void>;

export interface AuthorizationResult {
  principal?: TrustedPrincipal;
  reasonCode:
    | 'allowed'
    | 'auth_not_configured'
    | 'missing_bearer_token'
    | 'inactive_token'
    | 'invalid_claims'
    | 'tenant_not_allowed'
    | 'missing_scope'
    | 'introspection_unavailable';
}

interface IntrospectionPayload {
  active?: unknown;
  sub?: unknown;
  iss?: unknown;
  aud?: unknown;
  exp?: unknown;
  iat?: unknown;
  tenant_id?: unknown;
  scope?: unknown;
  jti?: unknown;
}

const REQUIRED_SCOPE = 'ghost:cybersecurity:read';

function hasAudience(aud: unknown, expected: string): boolean {
  return typeof aud === 'string'
    ? aud === expected
    : Array.isArray(aud) && aud.some((entry) => entry === expected);
}

async function safeAudit(
  sink: AuditSink,
  outcome: InstitutionalAuditEvent['outcome'],
  reasonCode: string,
  subjectId?: string,
  tenantId?: string,
  pseudonymKey?: string,
): Promise<boolean> {
  try {
    const digest = (value: string) => createHmac('sha256', pseudonymKey || 'ghost-ai-audit-pseudonym').update(value).digest('hex');
    await sink({
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      action: 'cybersecurity_access',
      outcome,
      reasonCode,
      ...(subjectId ? { subjectId: digest(subjectId) } : {}),
      ...(tenantId ? { tenantId: digest(tenantId) } : {}),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * RFC 7662 OAuth 2.0 token introspection. No token caching: active/revocation
 * status is checked on every protected request. Failure always denies access.
 */
export async function authorizeInstitutionalBearer(
  authorizationHeader: string | undefined,
  config: ServerConfig,
  options: {
    fetcher?: typeof fetch;
    auditFetcher?: typeof fetch;
    audit?: AuditSink;
    nowSeconds?: number;
    requiredScope?: string;
  } = {},
): Promise<AuthorizationResult> {
  const audit: AuditSink = options.audit ?? (config.institutionalAuthEnabled
    ? async (event) => {
        const response = await (options.auditFetcher ?? fetch)(config.institutionalAuditUrl as string, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.institutionalAuditToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(event),
          signal: AbortSignal.timeout(5000),
          redirect: 'error',
        });
        if (!response.ok) throw new Error('audit_service_rejected_event');
      }
    : (event) => {
        // No access can be granted without complete IdP and audit configuration.
        process.stdout.write(`GHOST_AUDIT ${JSON.stringify(event)}\n`);
      });

  if (!config.institutionalAuthEnabled) {
    await safeAudit(audit, 'denied', 'auth_not_configured');
    return { reasonCode: 'auth_not_configured' };
  }

  const match = authorizationHeader?.match(/^Bearer ([A-Za-z0-9._~+/-]+=*)$/);
  const token = match?.[1];
  if (!token || token.length > 8192) {
    await safeAudit(audit, 'denied', 'missing_bearer_token');
    return { reasonCode: 'missing_bearer_token' };
  }

  try {
    const body = new URLSearchParams({ token });
    const credentials = Buffer.from(
      `${config.institutionalClientId}:${config.institutionalClientSecret}`,
    ).toString('base64');
    const response = await (options.fetcher ?? fetch)(
      config.institutionalIntrospectionUrl as string,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body,
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      },
    );
    if (!response.ok) throw new Error('introspection_http_error');
    const rawClaims = await response.text();
    if (rawClaims.length > 16_384) throw new Error('introspection_response_too_large');
    const claims = JSON.parse(rawClaims) as IntrospectionPayload;
    if (claims.active !== true) {
      await safeAudit(audit, 'denied', 'inactive_token');
      return { reasonCode: 'inactive_token' };
    }

    const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
    const validClaims =
      typeof claims.sub === 'string' && claims.sub.trim().length > 0 &&
      claims.iss === config.institutionalIssuer &&
      hasAudience(claims.aud, config.institutionalAudience as string) &&
      typeof claims.exp === 'number' && Number.isFinite(claims.exp) && claims.exp > now &&
      typeof claims.iat === 'number' && Number.isFinite(claims.iat) && claims.iat <= now + 60 &&
      claims.exp - claims.iat <= 3600 &&
      typeof claims.tenant_id === 'string' && claims.tenant_id.trim().length > 0 &&
      typeof claims.scope === 'string';

    if (!validClaims) {
      await safeAudit(audit, 'denied', 'invalid_claims');
      return { reasonCode: 'invalid_claims' };
    }

    const tenantId = claims.tenant_id as string;
    const subject = claims.sub as string;
    if (!config.institutionalTenantAllowlist.includes(tenantId)) {
      await safeAudit(audit, 'denied', 'tenant_not_allowed', subject, tenantId, config.institutionalAuditToken);
      return { reasonCode: 'tenant_not_allowed' };
    }

    const scopes = (claims.scope as string).split(/\s+/).filter(Boolean);
    if (!scopes.includes(options.requiredScope ?? REQUIRED_SCOPE)) {
      await safeAudit(audit, 'denied', 'missing_scope', subject, tenantId, config.institutionalAuditToken);
      return { reasonCode: 'missing_scope' };
    }

    const principal: TrustedPrincipal = {
      subject,
      tenantId,
      verified: true,
      active: true,
      capabilities: ['defensive_cybersecurity'],
      authorizationExpiresAt: (claims.exp as number) * 1000,
      revoked: false,
      scopes,
    };
    if (!(await safeAudit(audit, 'allowed', 'allowed', subject, tenantId, config.institutionalAuditToken))) {
      return { reasonCode: 'introspection_unavailable' };
    }
    return { principal, reasonCode: 'allowed' };
  } catch {
    await safeAudit(audit, 'unavailable', 'introspection_unavailable');
    return { reasonCode: 'introspection_unavailable' };
  }
}
