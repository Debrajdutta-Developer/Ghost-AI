import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { NextFunction, Request, Response } from 'express';

type AuthOptions = {
  required: boolean;
  issuer?: string;
  jwksUrl?: string;
  keySetFactory?: (url: URL) => JWTVerifyGetKey;
};

const remoteKeySets = new Map<string, JWTVerifyGetKey>();

function remoteKeySet(url: URL): JWTVerifyGetKey {
  const key = url.toString();
  const cached = remoteKeySets.get(key);
  if (cached) return cached;
  const keySet = createRemoteJWKSet(url);
  remoteKeySets.set(key, keySet);
  return keySet;
}

/**
 * Verifies a Neon Auth access JWT for the core Express API.
 * The browser-supplied user ID is never trusted; identity comes only from
 * the verified token subject and is attached to res.locals.
 */
export function createNeonAuthMiddleware(options: AuthOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!options.required) {
      next();
      return;
    }

    if (!options.issuer || !options.jwksUrl) {
      res.status(503).json({ error: 'authentication_unavailable' });
      return;
    }

    const token = req.header('x-ghost-session');
    if (!token || token.length > 8192 || token.split('.').length !== 3) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    let issuerUrl: URL;
    let jwksUrl: URL;
    try {
      issuerUrl = new URL(options.issuer);
      jwksUrl = new URL(options.jwksUrl);
      if (issuerUrl.protocol !== 'https:' || jwksUrl.protocol !== 'https:' ||
          issuerUrl.username || issuerUrl.password || issuerUrl.hash ||
          jwksUrl.username || jwksUrl.password || jwksUrl.hash) {
        res.status(503).json({ error: 'authentication_unavailable' });
        return;
      }
    } catch {
      res.status(503).json({ error: 'authentication_unavailable' });
      return;
    }

    try {
      const keySet = options.keySetFactory
        ? options.keySetFactory(jwksUrl)
        : remoteKeySet(jwksUrl);
      const { payload } = await jwtVerify(token, keySet, {
        issuer: issuerUrl.origin,
        algorithms: ['EdDSA'],
      });
      if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 256) {
        res.status(401).json({ error: 'unauthorized' });
        return;
      }
      res.locals.ghostUserId = payload.sub;
      next();
    } catch {
      res.status(401).json({ error: 'unauthorized' });
    }
  };
}
