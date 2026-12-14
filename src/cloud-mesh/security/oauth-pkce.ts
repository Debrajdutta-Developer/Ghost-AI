export interface OAuthPendingAuthorization {
  stateHash: string;
  userId: string;
  providerId: 'github' | 'cloudflare' | 'google-drive' | 'neon';
  grantId: string;
  redirectUri: string;
  codeVerifier: string;
  nonce: string;
  expiresAt: number;
}

export interface OAuthStateStore {
  put(record: OAuthPendingAuthorization): Promise<void>;
  consume(stateHash: string, now: number): Promise<OAuthPendingAuthorization | null>;
}

export interface OAuthProviderConfig {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  allowedRedirectUris: string[];
  scopes: string[];
  authorizationParams?: Record<string, string>;
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replaceAll('+', '-').replaceAll('/', '_');
}

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return new Uint8Array(digest);
}

function randomToken(bytes = 32): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

function validateHttpsUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new Error('OAuth endpoints and redirect URIs must be safe HTTPS URLs.');
  }
  return url;
}

/** OAuth authorization-code + PKCE initiation primitives. State storage must be durable and one-time. */
export class OAuthPkceService {
  constructor(private readonly store: OAuthStateStore, private readonly ttlSeconds = 600) {
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 900) {
      throw new Error('OAuth state TTL must be between 60 and 900 seconds.');
    }
  }

  async begin(input: {
    userId: string;
    providerId: OAuthPendingAuthorization['providerId'];
    grantId: string;
    config: OAuthProviderConfig;
    now?: number;
  }): Promise<{ authorizationUrl: string }> {
    if (!input.userId.trim() || input.userId.length > 256) throw new Error('A valid user ID is required.');
    if (!input.grantId.trim() || input.grantId.length > 128) throw new Error('A valid pending grant ID is required.');
    const endpoint = validateHttpsUrl(input.config.authorizationEndpoint);
    const redirect = validateHttpsUrl(input.config.redirectUri);
    const allowed = input.config.allowedRedirectUris.map((uri) => validateHttpsUrl(uri).toString());
    if (!allowed.includes(redirect.toString())) throw new Error('OAuth redirect URI is not allowlisted.');
    if (!input.config.clientId.trim() || input.config.clientId.length > 512) throw new Error('OAuth client ID is invalid.');
    if (input.config.scopes.length > 64 || input.config.scopes.some((scope) => !scope.trim() || scope.length > 128)) {
      throw new Error('OAuth scopes are invalid.');
    }

    const state = randomToken(32);
    const nonce = randomToken(32);
    const codeVerifier = randomToken(32);
    const stateHash = base64Url(await sha256(state));
    const challenge = base64Url(await sha256(codeVerifier));
    const now = input.now ?? Date.now();
    await this.store.put({
      stateHash, userId: input.userId, providerId: input.providerId,
      grantId: input.grantId, redirectUri: redirect.toString(), codeVerifier, nonce,
      expiresAt: now + this.ttlSeconds * 1000,
    });

    endpoint.searchParams.set('response_type', 'code');
    endpoint.searchParams.set('client_id', input.config.clientId);
    endpoint.searchParams.set('redirect_uri', redirect.toString());
    endpoint.searchParams.set('scope', input.config.scopes.join(' '));
    endpoint.searchParams.set('state', state);
    endpoint.searchParams.set('nonce', nonce);
    endpoint.searchParams.set('code_challenge', challenge);
    endpoint.searchParams.set('code_challenge_method', 'S256');
    const reserved = new Set([
      'response_type', 'client_id', 'redirect_uri', 'scope', 'state', 'nonce',
      'code_challenge', 'code_challenge_method',
    ]);
    for (const [name, value] of Object.entries(input.config.authorizationParams ?? {})) {
      if (!/^[a-z_]{1,40}$/.test(name) || reserved.has(name) ||
          typeof value !== 'string' || !value.trim() || value.length > 256) {
        throw new Error('Invalid provider-specific OAuth authorization parameter.');
      }
      endpoint.searchParams.set(name, value);
    }
    return { authorizationUrl: endpoint.toString() };
  }

  async consume(state: string, now = Date.now()): Promise<OAuthPendingAuthorization | null> {
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(state)) return null;
    const stateHash = base64Url(await sha256(state));
    const record = await this.store.consume(stateHash, now);
    if (!record || record.expiresAt <= now || !record.grantId) return null;
    return record;
  }
}

/** In-memory adapter is for tests only; production must use a durable atomic consume implementation. */
export class InMemoryOAuthStateStore implements OAuthStateStore {
  private readonly records = new Map<string, OAuthPendingAuthorization>();
  async put(record: OAuthPendingAuthorization): Promise<void> { this.records.set(record.stateHash, record); }
  async consume(stateHash: string, now: number): Promise<OAuthPendingAuthorization | null> {
    const record = this.records.get(stateHash);
    this.records.delete(stateHash);
    return record && record.expiresAt > now ? record : null;
  }
}
