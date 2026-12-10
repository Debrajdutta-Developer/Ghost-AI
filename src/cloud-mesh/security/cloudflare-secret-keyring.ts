import type { CredentialVaultKeyring } from './credential-vault';

export interface CloudflareVaultBindings {
  VAULT_ACTIVE_KEY_VERSION?: string;
  VAULT_KEY_V1?: string;
  VAULT_KEY_V2?: string;
  VAULT_KEY_V3?: string;
}

const VERSIONED_BINDINGS: Record<number, keyof CloudflareVaultBindings> = {
  1: 'VAULT_KEY_V1',
  2: 'VAULT_KEY_V2',
  3: 'VAULT_KEY_V3',
};

function decodeKey(value: string): Uint8Array {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Vault key must be valid padded base64.');
  }
  const binary = atob(value);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (bytes.byteLength !== 32) throw new Error('Vault key must decode to exactly 32 bytes.');
  return bytes;
}

/** Cloudflare Worker secret binding adapter. Store each VAULT_KEY_Vn as a secret, never a var. */
export class CloudflareSecretKeyring implements CredentialVaultKeyring {
  private readonly cache = new Map<number, Promise<CryptoKey>>();

  constructor(private readonly bindings: CloudflareVaultBindings) {}

  async getActiveVersion(): Promise<number> {
    const raw = this.bindings.VAULT_ACTIVE_KEY_VERSION;
    if (!raw || !/^[1-3]$/.test(raw)) throw new Error('Vault active key version is not configured.');
    return Number(raw);
  }

  async getWrappingKey(version: number): Promise<CryptoKey | null> {
    const bindingName = VERSIONED_BINDINGS[version];
    if (!bindingName) return null;
    const encoded = this.bindings[bindingName];
    if (!encoded) return null;

    let pending = this.cache.get(version);
    if (!pending) {
      pending = (async () => {
        const raw = decodeKey(encoded);
        try {
          return await crypto.subtle.importKey(
            'raw',
            Uint8Array.from(raw).buffer as ArrayBuffer,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt'],
          );
        } finally {
          raw.fill(0);
        }
      })();
      this.cache.set(version, pending);
    }
    try {
      return await pending;
    } catch {
      this.cache.delete(version);
      throw new Error('Vault wrapping key could not be loaded.');
    }
  }
}
