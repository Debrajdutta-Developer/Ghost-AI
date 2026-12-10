import { Hono } from 'hono';
import {
  createManagedAuthMiddleware,
  type ManagedAuthBindings,
  type ManagedAuthVariables,
} from './auth';

export interface ControlPlaneBindings extends ManagedAuthBindings {
  APP_ORIGIN?: string;
  HYPERDRIVE?: { connectionString: string };
}

type WorkerEnv = {
  Bindings: ControlPlaneBindings;
  Variables: ManagedAuthVariables;
};

const securityHeaders: Record<string, string> = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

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

    // Readiness remains blocked until the durable task repository is implemented.
    return context.json(
      { status: 'blocked', missing: ['durable_task_repository_not_implemented'] },
      503,
    );
  });

  app.use('/api/v1/*', createManagedAuthMiddleware());

  app.get('/api/v1/me', (context) =>
    context.json({ userId: context.get('authenticatedUserId') }),
  );

  app.post('/api/v1/tasks', (context) =>
    context.json(
      {
        error: 'control_plane_not_configured',
        message: 'Task writes are disabled until durable storage and authorization policy are implemented.',
      },
      503,
    ),
  );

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
