import { createHash } from 'node:crypto';
import type { KnowledgeRetrievalAdapter, RetrievedKnowledgeSource } from './source-retrieval-workflow.ts';

interface FlowdaPayload {
  markdown?: unknown;
  content?: unknown;
  title?: unknown;
  data?: unknown;
  result?: unknown;
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Optional Flowda extraction adapter. The caller must enforce the exact source
 * host allowlist before this adapter is invoked. Sending a URL to Flowda shares
 * that URL with the external extraction provider; enable only after reviewing
 * the provider's terms and privacy requirements.
 */
export class FlowdaExtractionAdapter implements KnowledgeRetrievalAdapter {
  constructor(
    private readonly apiKey: string,
    private readonly rightsBasis: string,
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 12_000,
  ) {
    if (!apiKey.trim()) throw new Error('Flowda API key is required.');
    if (!rightsBasis.trim()) throw new Error('A source rights/provenance policy statement is required.');
  }

  async retrieve(locator: string, signal: AbortSignal): Promise<RetrievedKnowledgeSource> {
    const url = new URL(locator);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) {
      throw new Error('Flowda extraction accepts only approved HTTPS source URLs.');
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, this.timeoutMs);
    try {
      const response = await this.fetcher('https://openapi.flowda.ai/v1/extract', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ url: url.toString(), formats: ['markdown'] }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(response.status === 429
        ? 'Flowda extraction rate limit reached.'
        : 'Flowda extraction request failed.');
      const payload = await response.json() as FlowdaPayload;
      const data = payload.data && typeof payload.data === 'object'
        ? payload.data as FlowdaPayload
        : payload.result && typeof payload.result === 'object'
          ? payload.result as FlowdaPayload
          : payload;
      const content = readText(data.markdown) || readText(data.content);
      if (!content) throw new Error('Flowda response did not contain Markdown content.');
      if (Buffer.byteLength(content, 'utf8') > 2_000_000) {
        throw new Error('Flowda extraction exceeded the 2 MB source limit.');
      }
      const host = url.hostname.toLowerCase();
      const id = `flowda-${createHash('sha256').update(url.toString()).digest('hex').slice(0, 24)}`;
      return {
        id,
        title: readText(data.title).slice(0, 240) || host,
        locator: url.toString(),
        publisher: host,
        retrievedAt: new Date().toISOString(),
        rightsBasis: this.rightsBasis,
        content,
      };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }
}
