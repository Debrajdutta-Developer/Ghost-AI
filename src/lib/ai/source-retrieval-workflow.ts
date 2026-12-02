import {
  createKnowledgeSourceSnapshot,
  validateCitationIntegrity,
  verifySourceContent,
  type CitationIntegrityReport,
  type KnowledgeSourceRecord,
  type KnowledgeSourceSnapshot,
} from './citation-integrity.ts';

export interface RetrievedKnowledgeSource {
  id: string;
  title: string;
  locator: string;
  publisher?: string;
  publishedAt?: string;
  retrievedAt: string;
  rightsBasis: string;
  content: string;
}

export interface KnowledgeRetrievalAdapter {
  /**
   * Implemented by a trusted, rights-aware connector. It must not follow
   * redirects or access a host outside the workflow's allowlist.
   * This contract itself performs no network request.
   */
  retrieve(locator: string, signal: AbortSignal): Promise<RetrievedKnowledgeSource>;
}

export interface SourceRetrievalWorkflowOptions {
  adapter: KnowledgeRetrievalAdapter;
  allowedHosts: readonly string[];
  timeoutMs?: number;
  maxContentBytes?: number;
}

export interface SourceRetrievalWorkflowResult {
  snapshots: KnowledgeSourceSnapshot[];
  sources: KnowledgeSourceRecord[];
  citationReport: CitationIntegrityReport;
  contentIntegrity: Array<{ sourceId: string; valid: boolean }>;
  limitations: string[];
}

const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_MAX_CONTENT_BYTES = 2_000_000;

function normalizeAllowedHosts(hosts: readonly string[]): Set<string> {
  return new Set(hosts.map((host) => host.trim().toLowerCase()).filter(Boolean));
}

function validateApprovedLocator(locator: string, allowedHosts: Set<string>): URL {
  let url: URL;
  try {
    url = new URL(locator);
  } catch {
    throw new Error('Source locator must be a valid HTTPS URL.');
  }

  const hostname = url.hostname.toLowerCase();
  const isIpLiteral = hostname.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
  if (
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== '' ||
    url.port !== '' ||
    url.hash !== '' ||
    isIpLiteral ||
    !allowedHosts.has(hostname)
  ) {
    throw new Error('Source locator is not approved by the HTTPS host allowlist.');
  }
  return url;
}

/**
 * Runs an injected, trusted retrieval adapter through host policy, bounded
 * retrieval, immutable-content snapshotting, hash verification and citation
 * validation. No default network adapter or persistence is provided.
 */
export async function runSourceRetrievalWorkflow(
  answer: string,
  locators: readonly string[],
  options: SourceRetrievalWorkflowOptions,
): Promise<SourceRetrievalWorkflowResult> {
  if (locators.length === 0) {
    throw new Error('At least one approved source locator is required.');
  }
  if (locators.length > 8) {
    throw new Error('A maximum of 8 sources may be retrieved per workflow.');
  }

  const allowedHosts = normalizeAllowedHosts(options.allowedHosts);
  if (allowedHosts.size === 0) {
    throw new Error('The source host allowlist must not be empty.');
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxContentBytes = options.maxContentBytes ?? DEFAULT_MAX_CONTENT_BYTES;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 500 || timeoutMs > 30_000) {
    throw new Error('Source retrieval timeout must be between 500 and 30000 ms.');
  }
  if (!Number.isInteger(maxContentBytes) || maxContentBytes < 1 || maxContentBytes > DEFAULT_MAX_CONTENT_BYTES) {
    throw new Error('Source content limit must be between 1 byte and 2 MB.');
  }

  const uniqueLocators = [...new Set(locators.map((locator) => locator.trim()))];
  if (uniqueLocators.length !== locators.length) {
    throw new Error('Duplicate source locators are not allowed.');
  }

  const snapshots: KnowledgeSourceSnapshot[] = [];
  for (const locator of uniqueLocators) {
    const approvedUrl = validateApprovedLocator(locator, allowedHosts);
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => {
        controller.abort();
        reject(new Error('Source retrieval timed out.'));
      }, timeoutMs);
    });
    try {
      const retrieved = await Promise.race([
        options.adapter.retrieve(approvedUrl.toString(), controller.signal),
        timeoutPromise,
      ]);
      if (retrieved.locator !== approvedUrl.toString()) {
        throw new Error('Retrieval adapter returned a locator that does not match the approved request.');
      }
      if (Buffer.byteLength(retrieved.content, 'utf8') > maxContentBytes) {
        throw new Error('Retrieved source exceeds the configured content limit.');
      }
      snapshots.push(createKnowledgeSourceSnapshot(retrieved));
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }

  const sources = snapshots.map((snapshot) => snapshot.record);
  const citationReport = validateCitationIntegrity(answer, sources);
  const contentIntegrity = snapshots.map((snapshot) => ({
    sourceId: snapshot.record.id,
    valid: verifySourceContent(snapshot.record, snapshot.content).valid,
  }));

  return {
    snapshots,
    sources,
    citationReport,
    contentIntegrity,
    limitations: [
      'Retrieval is performed only by the injected trusted adapter; this module has no live network connector.',
      'The host allowlist is exact-match and does not establish that a publisher or document is authoritative.',
      'Rights basis is supplied by the adapter and must be independently established; it is not legally adjudicated here.',
      'Citation integrity verifies references and snapshot hashes, not whether a source supports a particular claim.',
      'Snapshots are returned to the caller and are not persisted by this workflow.',
    ],
  };
}
