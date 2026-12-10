import { createMiddleware } from 'hono/factory';
import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTVerifyGetKey,
} from 'jose';

export interface ManagedAuthBindings {
  NEON_AUTH_BASE_URL?: string;
  NEON_AUTH_JWKS_URL?: string;
}

export interface ManagedAuthVariables {
  authenticatedUserId: string;
}

export type ManagedAuthEnvironment = {
  Bindings: ManagedAuthBindings;
  Variables: ManagedAuthVariables;
};

type MiddlewareOptions = {
  keySetFactory?: (url: URL) => JWTVerifyGetKey;
};

const remoteKeySets = new Map<string, JWTVerifyGetKey>();

function getRemoteKeySet(url: URL): JWTVerifyGetKey {
  const key = url.toString();
  const cached = remoteKeySets.get(key);
  if (cached) return cached;

  const keySet = createRemoteJWKSet(url);
  remoteKeySets.set(key, keySet);
  return keySet;
}

export function createManagedAuthMiddleware(options: MiddlewareOptions = {}) {
  return createMiddleware<ManagedAuthEnvironment>(async (context, next) => {
    const authorization = context.req.header('Authorization') ?? '';
    const match = authorization.match(/^Bearer ([^\\s]+)$/i);

    if (!match || match[1].length > 8192) {
      return context.json({ error: 'unauthorized' }, 401);
    }

    const baseUrl = context.env?.NEON_AUTH_BASE_URL;
    const jwksUrl = context.env?.NEON_AUTH_JWKS_URL;

    if (!baseUrl || !jwksUrl) {
      return context.json({ error: 'authentication_unavailable' }, 503);
    }

    let issuer: string;
    let keySet: JWTVerifyGetKey;

    try {
      const parsedBaseUrl = new URL(baseUrl);
      const parsedJwksUrl = new URL(jwksUrl);

      if (parsedBaseUrl.protocol !== 'https:' || parsedJwksUrl.protocol !== 'https:') {
        return context.json({ error: 'authentication_unavailable' }, 503);
      }

      issuer = parsedBaseUrl.origin;
      keySet = options.keySetFactory
        ? options.keySetFactory(parsedJwksUrl)
        : getRemoteKeySet(parsedJwksUrl);
    } catch {
      return context.json({ error: 'authentication_unavailable' }, 503);
    }

    let userId: string;
    try {
      const { payload } = await jwtVerify(match[1], keySet, {
        issuer,
        algorithms: ['EdDSA'],
      });

      if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
        return context.json({ error: 'unauthorized' }, 401);
      }
      userId = payload.sub;
    } catch {
      return context.json({ error: 'unauthorized' }, 401);
    }

    context.set('authenticatedUserId', userId);
    await next();
  });
}
