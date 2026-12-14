import { Router, type Request, type Response } from 'express';
import type { Pool } from 'pg';
import type { ServerConfig } from '../config/server-config.ts';
import { authorizeInstitutionalBearer, type AuditSink } from './institutional-auth.ts';
import {
  ApprovalError,
  HumanApprovalEngine,
  approvalPrincipalFromTrusted,
} from './human-approval.ts';
import { PostgresApprovalRepository } from './postgres-approval-repository.ts';

export interface ApprovalRouteDependencies {
  config: ServerConfig;
  pool?: Pool;
  introspectionFetch?: typeof fetch;
  auditFetch?: typeof fetch;
  auditSink?: AuditSink;
}

function sendApprovalError(res: Response, error: unknown): void {
  if (!(error instanceof ApprovalError)) {
    res.status(503).json({ error: 'Approval service is unavailable.' });
    return;
  }
  const status: Record<string, number> = {
    INVALID_REQUEST: 400,
    UNTRUSTED_PRINCIPAL: 403,
    NOT_FOUND: 404,
    NOT_PENDING: 409,
    SELF_APPROVAL: 403,
    REVIEW_SCOPE_REQUIRED: 403,
    REQUEST_EXPIRED: 410,
    PAYLOAD_MISMATCH: 409,
    TENANT_MISMATCH: 403,
    REQUESTER_MISMATCH: 403,
    CONCURRENT_UPDATE: 409,
    NOT_APPROVED: 409,
  };
  res.status(status[error.code] ?? 400).json({ error: error.code });
}

export function createApprovalRouter(deps: ApprovalRouteDependencies): Router {
  const router = Router();
  const repository = deps.pool ? new PostgresApprovalRepository(deps.pool) : undefined;
  const engine = repository ? new HumanApprovalEngine(repository) : undefined;

  async function authenticate(req: Request, res: Response, scope: string) {
    const result = await authorizeInstitutionalBearer(
      req.header('authorization'),
      deps.config,
      {
        fetcher: deps.introspectionFetch,
        auditFetcher: deps.auditFetch,
        audit: deps.auditSink,
        requiredScope: scope,
      },
    );
    if (!result.principal) {
      res.status(403).json({ error: 'Verified institutional authorization is required.' });
      return undefined;
    }
    try {
      return approvalPrincipalFromTrusted(result.principal);
    } catch {
      res.status(403).json({ error: 'Verified institutional authorization is required.' });
      return undefined;
    }
  }

  function requirePersistentStore(res: Response): boolean {
    if (!deps.pool || !repository || !engine) {
      res.status(503).json({ error: 'Persistent approval storage is not configured.' });
      return false;
    }
    return true;
  }

  router.post('/', async (req, res) => {
    if (!requirePersistentStore(res)) return;
    const principal = await authenticate(req, res, 'ghost:cybersecurity:read');
    if (!principal) return;
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'A JSON object is required.' });
      return;
    }
    if (typeof body.action !== 'string' || !/^[a-z][a-z0-9_.:-]{2,119}$/.test(body.action) ||
        typeof body.justification !== 'string' ||
        !Object.prototype.hasOwnProperty.call(body, 'payload')) {
      res.status(400).json({ error: 'Invalid approval request fields.' });
      return;
    }
    try {
      const request = await engine!.request(principal, {
        action: body.action,
        justification: body.justification,
        payload: body.payload,
      });
      res.status(201).json(request);
    } catch (error) {
      sendApprovalError(res, error);
    }
  });

  router.post('/:id/decision', async (req, res) => {
    if (!requirePersistentStore(res)) return;
    const principal = await authenticate(req, res, 'ghost:approval:review');
    if (!principal) return;
    const body = req.body as Record<string, unknown> | null;
    if (!body || (body.decision !== 'approve' && body.decision !== 'reject') ||
        typeof body.reason !== 'string') {
      res.status(400).json({ error: 'A valid decision and reason are required.' });
      return;
    }
    try {
      const request = await engine!.decide(principal, req.params.id, body.decision, body.reason);
      res.json(request);
    } catch (error) {
      sendApprovalError(res, error);
    }
  });

  router.post('/:id/revoke', async (req, res) => {
    if (!requirePersistentStore(res)) return;
    const principal = await authenticate(req, res, 'ghost:approval:review');
    if (!principal) return;
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body.reason !== 'string') {
      res.status(400).json({ error: 'A revocation reason is required.' });
      return;
    }
    try {
      const request = await engine!.revoke(principal, req.params.id, body.reason);
      res.json(request);
    } catch (error) {
      sendApprovalError(res, error);
    }
  });

  router.post('/:id/consume', async (req, res) => {
    if (!requirePersistentStore(res)) return;
    const principal = await authenticate(req, res, 'ghost:cybersecurity:read');
    if (!principal) return;
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        typeof body.action !== 'string' ||
        !Object.prototype.hasOwnProperty.call(body, 'payload')) {
      res.status(400).json({ error: 'An action and its exact payload are required.' });
      return;
    }
    try {
      // Consumption is a one-time state transition only. It never executes the action.
      const request = await engine!.consume(principal, req.params.id, body.action, body.payload);
      res.json({ approval: request, execution: 'not_performed' });
    } catch (error) {
      sendApprovalError(res, error);
    }
  });

  router.get('/:id', async (req, res) => {
    if (!requirePersistentStore(res)) return;
    const principal = await authenticate(req, res, 'ghost:cybersecurity:read');
    if (!principal) return;
    try {
      const request = await repository!.get(req.params.id);
      if (!request) {
        res.status(404).json({ error: 'NOT_FOUND' });
        return;
      }
      if (request.tenantId !== principal.tenantId || request.requesterSubject !== principal.subject) {
        res.status(404).json({ error: 'NOT_FOUND' });
        return;
      }
      res.json(request);
    } catch (error) {
      sendApprovalError(res, error);
    }
  });

  return router;
}
