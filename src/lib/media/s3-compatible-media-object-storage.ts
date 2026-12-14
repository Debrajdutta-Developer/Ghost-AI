import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { MediaType, MediaOutputRetention } from './media-contract.ts';

export interface MediaObjectStorage {
  createUploadUrl(input: { jobId: string; mediaType: MediaType; retention: MediaOutputRetention; mimeType: string }): { objectKey: string; url: string; expiresInSeconds: number };
  createDownloadUrl(objectKey: string, expiresInSeconds?: number): string;
}

interface S3CompatibleOptions {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
  now?: () => Date;
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
  'video/mp4': 'mp4', 'video/webm': 'webm',
  'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg',
};

function hmac(key: Buffer | string, value: string, encoding?: 'hex'): Buffer | string {
  const digest = createHmac('sha256', key).update(value).digest();
  return encoding ? digest.toString(encoding) : digest;
}

function encode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase());
}

function encodePath(path: string): string {
  return path.split('/').map(encode).join('/');
}

function validKey(key: string): boolean {
  return key.length <= 512 && /^[A-Za-z0-9_./-]+$/.test(key) && !key.startsWith('/') &&
    !key.split('/').some((part) => part === '.' || part === '..');
}

export class S3CompatibleMediaObjectStorage implements MediaObjectStorage {
  private readonly endpoint: URL;
  private readonly now: () => Date;

  constructor(private readonly options: S3CompatibleOptions) {
    this.endpoint = new URL(options.endpoint);
    if (this.endpoint.protocol !== 'https:' || this.endpoint.username || this.endpoint.password ||
        this.endpoint.search || this.endpoint.hash || this.endpoint.pathname !== '/' ||
        !/^[a-z0-9][a-z0-9.-]{1,62}$/i.test(options.bucket) ||
        !/^[A-Za-z0-9/+=,.@_-]{3,128}$/.test(options.accessKeyId) ||
        options.secretAccessKey.length < 16) {
      throw new Error('invalid_media_object_storage_configuration');
    }
    if (options.publicBaseUrl) {
      const publicUrl = new URL(options.publicBaseUrl);
      if (publicUrl.protocol !== 'https:' || publicUrl.username || publicUrl.password || publicUrl.search || publicUrl.hash) {
        throw new Error('invalid_media_public_base_url');
      }
    }
    this.now = options.now ?? (() => new Date());
  }

  private presign(method: 'PUT' | 'GET', key: string, expiresInSeconds: number, contentType?: string): string {
    if (!validKey(key) || !Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 3600) {
      throw new Error('invalid_media_object_request');
    }
    const now = this.now();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const region = 'auto';
    const service = 's3';
    const scope = dateStamp + '/' + region + '/' + service + '/aws4_request';
    const host = this.endpoint.host;
    const canonicalUri = encodePath('/' + this.options.bucket + '/' + key);
    const signedHeaders = contentType ? 'content-type;host' : 'host';
    const canonicalHeaders = contentType
      ? 'content-type:' + contentType.trim() + '\n' + 'host:' + host + '\n'
      : 'host:' + host + '\n';
    const params: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', this.options.accessKeyId + '/' + scope],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(expiresInSeconds)],
      ['X-Amz-SignedHeaders', signedHeaders],
    ];
    const canonicalQuery = params.map(([k,v]) => [encode(k), encode(v)] as const)
      .sort((a,b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
      .map(([k,v]) => k + '=' + v).join('&');
    const canonicalRequest = [method, canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope,
      createHash('sha256').update(canonicalRequest).digest('hex')].join('\n');
    const dateKey = hmac('AWS4' + this.options.secretAccessKey, dateStamp) as Buffer;
    const regionKey = hmac(dateKey, region) as Buffer;
    const serviceKey = hmac(regionKey, service) as Buffer;
    const signingKey = hmac(serviceKey, 'aws4_request') as Buffer;
    const signature = hmac(signingKey, stringToSign, 'hex') as string;
    const query = canonicalQuery + '&X-Amz-Signature=' + signature;
    return this.endpoint.origin + canonicalUri + '?' + query;
  }

  createUploadUrl(input: { jobId: string; mediaType: MediaType; retention: MediaOutputRetention; mimeType: string }) {
    const extension = MIME_EXTENSIONS[input.mimeType];
    if (!extension || !/^[0-9a-f-]{36}$/i.test(input.jobId)) throw new Error('unsupported_media_output');
    const objectKey = 'media/' + input.retention + '/' + input.mediaType + '/' + input.jobId + '/' + randomUUID() + '.' + extension;
    return {
      objectKey,
      url: this.presign('PUT', objectKey, 900, input.mimeType),
      expiresInSeconds: 900,
    };
  }

  createDownloadUrl(objectKey: string, expiresInSeconds = 300): string {
    if (!validKey(objectKey) || !objectKey.startsWith('media/')) throw new Error('invalid_media_object_key');
    return this.presign('GET', objectKey, expiresInSeconds);
  }
}

export function createS3CompatibleMediaObjectStorageFromEnv(env: Record<string, string | undefined> = process.env): MediaObjectStorage | undefined {
  const endpoint = env.GHOST_MEDIA_S3_ENDPOINT?.trim();
  const bucket = env.GHOST_MEDIA_S3_BUCKET?.trim();
  const accessKeyId = env.GHOST_MEDIA_S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.GHOST_MEDIA_S3_SECRET_ACCESS_KEY?.trim();
  if (![endpoint, bucket, accessKeyId, secretAccessKey].some(Boolean)) return undefined;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) throw new Error('incomplete_media_object_storage_configuration');
  return new S3CompatibleMediaObjectStorage({
    endpoint, bucket, accessKeyId, secretAccessKey,
    publicBaseUrl: env.GHOST_MEDIA_S3_PUBLIC_BASE_URL?.trim() || undefined,
  });
}
