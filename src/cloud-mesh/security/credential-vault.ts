import type { CloudMeshProviderId } from '../core/types';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const MAX_SECRET_BYTES = 64 * 1024;

export interface VaultKey { keyId: string; rawBase64: string }
export interface CredentialContext { userId: string; providerId: CloudMeshProviderId; credentialId: string }
export interface EncryptedCredential {
  version: 1;
  keyId: string;
  algorithm: 'A256GCM';
  iv: string;
  ciphertext: string;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function fromBase64(value: string): Uint8Array {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Error('invalid_base64');
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}
function validateContext(context: CredentialContext): void {
  if (!context.userId || context.userId.length > 256) throw new Error('invalid_user_id');
  if (!['github', 'cloudflare', 'google-drive', 'neon'].includes(context.providerId)) throw new Error('invalid_provider');
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(context.credentialId)) throw new Error('invalid_credential_id');
}
function additionalData(context: CredentialContext): Uint8Array {
  validateContext(context);
  return encoder.encode(JSON.stringify(['ghost-cloud-mesh-vault', 1, context.userId, context.providerId, context.credentialId]));
}
async function importKey(key: VaultKey, usage: KeyUsage[]): Promise<CryptoKey> {
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(key.keyId)) throw new Error('invalid_key_id');
  const raw = fromBase64(key.rawBase64);
  if (raw.byteLength !== 32) throw new Error('invalid_key_length');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, usage);
}

export async function encryptCredential(plaintext: string, context: CredentialContext, key: VaultKey): Promise<EncryptedCredential> {
  if (typeof plaintext !== 'string' || plaintext.length === 0) throw new Error('empty_credential');
  const bytes = encoder.encode(plaintext);
  if (bytes.byteLength > MAX_SECRET_BYTES) throw new Error('credential_too_large');
  const cryptoKey = await importKey(key, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(context), tagLength: 128 },
    cryptoKey, bytes,
  );
  return { version: 1, keyId: key.keyId, algorithm: 'A256GCM', iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

export async function decryptCredential(envelope: EncryptedCredential, context: CredentialContext, key: VaultKey): Promise<string> {
  if (envelope.version !== 1 || envelope.algorithm !== 'A256GCM' || envelope.keyId !== key.keyId) throw new Error('unsupported_or_wrong_key');
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  if (iv.byteLength !== 12 || ciphertext.byteLength < 16 || ciphertext.byteLength > MAX_SECRET_BYTES + 16) throw new Error('invalid_envelope');
  const cryptoKey = await importKey(key, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(context), tagLength: 128 },
    cryptoKey, ciphertext,
  );
  return decoder.decode(plaintext);
}

export async function rotateCredentialKey(envelope: EncryptedCredential, context: CredentialContext, oldKey: VaultKey, newKey: VaultKey): Promise<EncryptedCredential> {
  const plaintext = await decryptCredential(envelope, context, oldKey);
  return encryptCredential(plaintext, context, newKey);
}

export interface ProviderGrantInput {
  userId: string;
  providerId: CloudMeshProviderId;
  scopes: readonly string[];
  expiresAt: string;
  now?: string;
}
export function validateProviderGrant(input: ProviderGrantInput): { ok: true } | { ok: false; reason: string } {
  if (!input.userId || input.userId.length > 256) return { ok: false, reason: 'invalid_user' };
  if (!['github', 'cloudflare', 'google-drive', 'neon'].includes(input.providerId)) return { ok: false, reason: 'invalid_provider' };
  if (!Array.isArray(input.scopes) || input.scopes.length === 0 || input.scopes.length > 100) return { ok: false, reason: 'invalid_scopes' };
  if (input.scopes.some((scope) => typeof scope !== 'string' || !/^[a-zA-Z0-9:._/-]{1,128}$/.test(scope))) return { ok: false, reason: 'invalid_scopes' };
  const expiry = Date.parse(input.expiresAt);
  const now = Date.parse(input.now ?? new Date().toISOString());
  if (!Number.isFinite(expiry) || !Number.isFinite(now) || expiry <= now) return { ok: false, reason: 'grant_expired_or_invalid' };
  return { ok: true };
}
