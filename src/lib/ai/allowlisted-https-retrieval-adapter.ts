import { createHash } from 'node:crypto';
import { resolve4 } from 'node:dns/promises';
import https from 'node:https';
import { isIP } from 'node:net';
import type { KnowledgeRetrievalAdapter, RetrievedKnowledgeSource } from './source-retrieval-workflow.ts';

const MAX_BYTES = 2_000_000;
const REQUEST_TIMEOUT_MS = 12_000;

function isPublicIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return !(
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51) ||
    (a === 203 && b === 0)
  );
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function extractText(raw: string, contentType: string): { title: string; content: string } {
  if (contentType.includes('text/plain')) {
    return { title: 'Untitled text source', content: raw.replace(/\r/g, '').trim() };
  }
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    throw new Error('Only HTML and plain-text sources are supported.');
  }
  const title = decodeEntities(raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? 'Untitled web source')
    .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
  const content = decodeEntities(
    raw
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article)[^>]*>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
  ).replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { title, content };
}

function requestPinnedHttps(
  url: URL,
  pinnedAddress: string,
  signal: AbortSignal,
): Promise<{ body: string; contentType: string }> {
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: 'GET',
      headers: {
        Accept: 'text/html, application/xhtml+xml, text/plain;q=0.9',
        'Accept-Encoding': 'identity',
        'User-Agent': 'GHOST-AI-ResearchBot/0.1 (+source provenance; no automated crawling)',
      },
      servername: url.hostname,
      lookup: ((_hostname: string, _options: unknown, callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void) => {
        callback(null, pinnedAddress, 4);
      }) as never,
    }, (response) => {
      const status = response.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        response.resume();
        reject(new Error('Source redirects are not followed.'));
        return;
      }
      if (status !== 200) {
        response.resume();
        reject(new Error(`Source server returned HTTP ${status}.`));
        return;
      }
      const contentEncoding = String(response.headers['content-encoding'] ?? 'identity').toLowerCase();
      if (contentEncoding !== 'identity') {
        response.resume();
        reject(new Error('Compressed source responses are not supported.'));
        return;
      }
      const contentType = String(response.headers['content-type'] ?? '').toLowerCase();
      const declaredLength = Number(response.headers['content-length'] ?? 0);
      if (declaredLength > MAX_BYTES) {
        response.destroy(new Error('Source exceeds the 2 MB response limit.'));
        return;
      }
      const chunks: Buffer[] = [];
      let total = 0;
      response.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BYTES) {
          response.destroy(new Error('Source exceeds the 2 MB response limit.'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({ body: Buffer.concat(chunks).toString('utf8'), contentType }));
      response.on('error', reject);
    });
    const abort = () => request.destroy(new Error('Source retrieval aborted.'));
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error('Source request timed out.')));
    request.on('error', reject);
    request.on('close', () => signal.removeEventListener('abort', abort));
    request.end();
  });
}

/**
 * Live HTTPS retrieval for explicitly allowlisted public hosts.
 * DNS is resolved to IPv4 and the socket is pinned to that validated address,
 * preventing a second DNS lookup between validation and connection.
 */
export class AllowlistedHttpsRetrievalAdapter implements KnowledgeRetrievalAdapter {
  constructor(
    private readonly allowedHosts: readonly string[],
    private readonly rightsBasis: string,
  ) {
    if (allowedHosts.length === 0) throw new Error('At least one source host must be allowlisted.');
    if (!rightsBasis.trim()) throw new Error('A source rights/provenance policy statement is required.');
  }

  async retrieve(locator: string, signal: AbortSignal): Promise<RetrievedKnowledgeSource> {
    const url = new URL(locator);
    const hostname = url.hostname.toLowerCase();
    if (
      url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
      !this.allowedHosts.map((host) => host.toLowerCase()).includes(hostname) ||
      isIP(hostname) !== 0
    ) {
      throw new Error('Source URL is outside the configured HTTPS host allowlist.');
    }

    const addresses = await resolve4(hostname);
    const publicAddress = addresses.find(isPublicIpv4);
    if (!publicAddress) throw new Error('Source host did not resolve to a permitted public IPv4 address.');

    const response = await requestPinnedHttps(url, publicAddress, signal);
    const extracted = extractText(response.body, response.contentType);
    if (!extracted.content) throw new Error('Source did not contain extractable text.');
    const id = `web-${createHash('sha256').update(url.toString()).digest('hex').slice(0, 24)}`;
    return {
      id,
      title: extracted.title || hostname,
      locator: url.toString(),
      publisher: hostname,
      retrievedAt: new Date().toISOString(),
      rightsBasis: this.rightsBasis,
      content: extracted.content.slice(0, MAX_BYTES),
    };
  }
}
