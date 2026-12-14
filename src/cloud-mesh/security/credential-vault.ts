export interface CredentialVaultKeyring {
  /** Return a non-extractable AES-256-GCM wrapping key for this version. */
  getWrappingKey(version: number): Promise<CryptoKey | null>;
  /** Return the active key version; key material must remain in the platform secret store. */
  getActiveVersion(): Promise<number>;
}

export interface EncryptedCredential {
  algorithm: 'A256GCM-ENVELOPE';
  keyVersion: number;
  ciphertext: string;
  nonce: string;
  wrappedDataKey: string;
  wrappingNonce: string;
}

export interface CredentialContext {
  userId: string;
  providerId: string;
  grantId: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const NONCE_BYTES = 12;
const DATA_KEY_BYTES = 32;
const MAX_CREDENTIAL_BYTES = 32_768;

function assertContext(context: CredentialContext): void {
  for (const [name, value] of Object.entries(context)) {
    if (!value.trim() || value.length > 256) throw new Error(`Invalid credential context: ${name}.`);
  }
}

function aad(context: CredentialContext, purpose: 'credential' | 'data-key'): Uint8Array {
  assertContext(context);
  return encoder.encode(`ghost-cloud-mesh:v1:${purpose}:${context.userId}:${context.providerId}:${context.grantId}`);
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  // Copy into a guaranteed ArrayBuffer to satisfy Web Crypto's BufferSource contract.
  return Uint8Array.from(bytes).buffer as ArrayBuffer;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 !== 0) {
    throw new Error('Malformed encrypted credential encoding.');
  }
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function importAesKey(raw: Uint8Array): Promise<CryptoKey> {
  if (raw.byteLength !== DATA_KEY_BYTES) throw new Error('AES-256 key must contain exactly 32 bytes.');
  return crypto.subtle.importKey('raw', asArrayBuffer(raw), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function encryptBytes(
  key: CryptoKey,
  plaintext: Uint8Array,
  additionalData: Uint8Array,
): Promise<{ ciphertext: Uint8Array; nonce: Uint8Array }> {
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: asArrayBuffer(nonce), additionalData: asArrayBuffer(additionalData), tagLength: 128 },
    key,
    asArrayBuffer(plaintext),
  );
  return { ciphertext: new Uint8Array(ciphertext), nonce };
}

async function decryptBytes(
  key: CryptoKey,
  ciphertext: Uint8Array,
  nonce: Uint8Array,
  additionalData: Uint8Array,
): Promise<Uint8Array> {
  if (nonce.byteLength !== NONCE_BYTES) throw new Error('Invalid AES-GCM nonce.');
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: asArrayBuffer(nonce), additionalData: asArrayBuffer(additionalData), tagLength: 128 },
    key,
    asArrayBuffer(ciphertext),
  );
  return new Uint8Array(plaintext);
}

/**
 * Envelope encryption: a fresh random data-encryption key protects each credential;
 * a versioned platform-managed key wraps that data key. Plaintext is never persisted here.
 */
export class EncryptedCredentialVault {
  constructor(private readonly keyring: CredentialVaultKeyring) {}

  async encrypt(context: CredentialContext, secret: string): Promise<EncryptedCredential> {
    assertContext(context);
    const plaintext = encoder.encode(secret);
    if (!secret || plaintext.byteLength > MAX_CREDENTIAL_BYTES) {
      throw new Error('Credential must be non-empty and no larger than 32 KiB.');
    }

    const version = await this.keyring.getActiveVersion();
    if (!Number.isSafeInteger(version) || version < 1) throw new Error('Invalid vault key version.');
    const wrappingKey = await this.keyring.getWrappingKey(version);
    if (!wrappingKey) throw new Error('Active vault wrapping key is unavailable.');

    const rawDataKey = crypto.getRandomValues(new Uint8Array(DATA_KEY_BYTES));
    try {
      const dataKey = await importAesKey(rawDataKey);
      const encryptedSecret = await encryptBytes(dataKey, plaintext, aad(context, 'credential'));
      const wrappedKey = await encryptBytes(wrappingKey, rawDataKey, aad(context, 'data-key'));
      return {
        algorithm: 'A256GCM-ENVELOPE',
        keyVersion: version,
        ciphertext: toBase64(encryptedSecret.ciphertext),
        nonce: toBase64(encryptedSecret.nonce),
        wrappedDataKey: toBase64(wrappedKey.ciphertext),
        wrappingNonce: toBase64(wrappedKey.nonce),
      };
    } finally {
      rawDataKey.fill(0);
      plaintext.fill(0);
    }
  }

  async decrypt(context: CredentialContext, envelope: EncryptedCredential): Promise<string> {
    assertContext(context);
    if (envelope.algorithm !== 'A256GCM-ENVELOPE' ||
        !Number.isSafeInteger(envelope.keyVersion) || envelope.keyVersion < 1) {
      throw new Error('Unsupported credential envelope.');
    }
    const wrappingKey = await this.keyring.getWrappingKey(envelope.keyVersion);
    if (!wrappingKey) throw new Error('Vault key version is unavailable; credential cannot be decrypted.');
    const rawDataKey = await decryptBytes(
      wrappingKey,
      fromBase64(envelope.wrappedDataKey),
      fromBase64(envelope.wrappingNonce),
      aad(context, 'data-key'),
    );
    try {
      const dataKey = await importAesKey(rawDataKey);
      const plaintext = await decryptBytes(
        dataKey,
        fromBase64(envelope.ciphertext),
        fromBase64(envelope.nonce),
        aad(context, 'credential'),
      );
      try {
        return decoder.decode(plaintext);
      } finally {
        plaintext.fill(0);
      }
    } finally {
      rawDataKey.fill(0);
    }
  }

  /** Re-wraps only the data-encryption key; credential plaintext never enters JavaScript strings. */
  async rotate(context: CredentialContext, envelope: EncryptedCredential): Promise<EncryptedCredential> {
    assertContext(context);
    if (envelope.algorithm !== 'A256GCM-ENVELOPE' ||
        !Number.isSafeInteger(envelope.keyVersion) || envelope.keyVersion < 1) {
      throw new Error('Unsupported credential envelope.');
    }
    const activeVersion = await this.keyring.getActiveVersion();
    if (!Number.isSafeInteger(activeVersion) || activeVersion < 1) {
      throw new Error('Invalid active vault key version.');
    }
    if (activeVersion === envelope.keyVersion) return envelope;

    const oldWrappingKey = await this.keyring.getWrappingKey(envelope.keyVersion);
    const newWrappingKey = await this.keyring.getWrappingKey(activeVersion);
    if (!oldWrappingKey || !newWrappingKey) {
      throw new Error('Required vault key version is unavailable; rotation was not performed.');
    }

    const rawDataKey = await decryptBytes(
      oldWrappingKey,
      fromBase64(envelope.wrappedDataKey),
      fromBase64(envelope.wrappingNonce),
      aad(context, 'data-key'),
    );
    try {
      if (rawDataKey.byteLength !== DATA_KEY_BYTES) throw new Error('Invalid data-encryption key length.');
      const wrapped = await encryptBytes(newWrappingKey, rawDataKey, aad(context, 'data-key'));
      return {
        ...envelope,
        keyVersion: activeVersion,
        wrappedDataKey: toBase64(wrapped.ciphertext),
        wrappingNonce: toBase64(wrapped.nonce),
      };
    } finally {
      rawDataKey.fill(0);
    }
  }
}
