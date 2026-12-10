import { Hono } from 'hono';

export interface ControlPlaneBindings {
  APP_ORIGIN?: string;
  BETTER_AUTH_SECRET?: string;
  DATABASE_URL?: string;
}

type WorkerEnv = { Bindings: ControlPlaneBindings };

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
    if (!context.env?.DATABASE_URL) missing.push('database_binding');
    if (!context.env?.BETTER_AUTH_SECRET) missing.push('authentication_secret');
    if (!context.env?.APP_ORIGIN) missing.push('origin_allowlist');

    if (missing.length > 0) {
      return context.json(
        { status: 'blocked', missing },
        503,
      );
    }

    // Readiness remains blocked until the auth and database adapters are implemented.
    return context.json(
      { status: 'blocked', missing: ['auth_and_database_adapters_not_implemented'] },
      503,
    );
  });

  app.post('/api/v1/tasks', (context) =>
    context.json(
      {
        error: 'control_plane_not_configured',
        message: 'Task writes are disabled until authentication, authorization, and durable storage are implemented.',
      },
      503,
    ),
  );

  app.notFound((context) =>
    context.json({ error: 'not_found', requestId: context.req.header('X-Request-Id') ?? null }, 404),
  );

  app.onError((error, context) => {
    // Do not log request bodies, headers, cookies, or provider credentials.
    void error;
    return context.json({ error: 'internal_error' }, 500);
  });

  return app;
}

export const controlPlaneApp = createControlPlaneApp();
