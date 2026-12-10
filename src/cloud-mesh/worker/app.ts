import { Hono } from 'hono';
import {
  createManagedAuthMiddleware,
  type ManagedAuthBindings,
  type ManagedAuthVariables,
} from './auth';
import { PostgresCloudMeshTaskRepository } from '../db/postgres-task-repository';
import type { CloudMeshProviderId } from '../core/types';

export interface ControlPlaneBindings extends ManagedAuthBindings {
  APP_ORIGIN?: string;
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
]);

const securityHeaders: Record<string, string> = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

async function readJsonBody(context: Parameters<Parameters<Hono<WorkerEnv>['post']>[1]>[0]) {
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

function getTaskRepository(context: { env: ControlPlaneBindings }) {
  const connectionString = context.env.HYPERDRIVE?.connectionString;
  if (!connectionString) return null;
  return new PostgresCloudMeshTaskRepository(connectionString);
}

export function createControlPlaneApp() {
  const app = new Hono<WorkerEnv>();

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

  app.get('/readyz', (context) => {
    const missing: string[] = [];
    if (!context.env?.HYPERDRIVE) missing.push('hyperdrive_binding');
    if (!context.env?.NEON_AUTH_BASE_URL) missing.push('neon_auth_base_url');
    if (!context.env?.NEON_AUTH_JWKS_URL) missing.push('neon_auth_jwks_url');
    if (!context.env?.APP_ORIGIN) missing.push('origin_allowlist');

    if (missing.length > 0) {
      return context.json({ status: 'blocked', missing }, 503);
    }

    // Task planning and approval are available; external provider execution is not.
    return context.json(
      { status: 'blocked', missing: ['provider_execution_and_verification_not_implemented'] },
      503,
    );
  });

  app.use('/api/v1/*', createManagedAuthMiddleware());

  app.get('/api/v1/me', (context) =>
    context.json({ userId: context.get('authenticatedUserId') }),
  );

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
