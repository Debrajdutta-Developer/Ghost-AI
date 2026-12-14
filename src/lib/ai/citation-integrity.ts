import { createHash } from 'node:crypto';

/**
 * Deterministic citation-integrity checks for GHOST AI.
 *
 * This verifies reference identity and provenance metadata only. It does NOT
 * prove that a source is accurate or that it supports the nearby claim.
 */

export interface KnowledgeSourceRecord {
  id: string;
  title: string;
  locator: string;
  publisher?: string;
  publishedAt?: string;
  retrievedAt: string;
  contentSha256: string;
  rightsBasis: string;
}

export type CitationIntegrityStatus =
  | 'grounded'
  | 'partial'
  | 'ungrounded'
  | 'invalid';

export interface CitationIntegrityReport {
  status: CitationIntegrityStatus;
  citationIds: string[];
  validatedSourceIds: string[];
  unknownCitationIds: string[];
  malformedCitationCount: number;
  missingMetadata: Array<{ sourceId: string; fields: string[] }>;
  limitations: string[];
}

const CITATION_PATTERN = /\[\[source:([A-Za-z0-9._:-]{1,120})\]\]/g;
const MALFORMED_CITATION_PATTERN = /\[\[source:/g;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;

function isValidLocator(locator: string): boolean {
  try {
    const parsed = new URL(locator);
    return parsed.protocol === 'https:' || parsed.protocol === 'ghost:';
  } catch {
    return false;
  }
}

function isValidTimestamp(value: string | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0 &&
    Number.isFinite(Date.parse(value));
}

function sourceMetadataGaps(source: KnowledgeSourceRecord): string[] {
  const gaps: string[] = [];
  if (!source.title.trim()) gaps.push('title');
  if (!isValidLocator(source.locator)) gaps.push('locator');
  if (!isValidTimestamp(source.retrievedAt)) gaps.push('retrievedAt');
  if (!SHA256_PATTERN.test(source.contentSha256)) gaps.push('contentSha256');
  if (!source.rightsBasis.trim()) gaps.push('rightsBasis');
  return gaps;
}

/**
 * Citation syntax is [[source:SOURCE_ID]].
 * Duplicate source IDs, unknown references and malformed markers are surfaced.
 */
export function validateCitationIntegrity(
  answer: string,
  sources: readonly KnowledgeSourceRecord[],
): CitationIntegrityReport {
  const sourceById = new Map<string, KnowledgeSourceRecord>();
  const duplicateIds = new Set<string>();

  for (const source of sources) {
    if (sourceById.has(source.id)) duplicateIds.add(source.id);
    else sourceById.set(source.id, source);
  }

  const citationIds: string[] = [];
  for (const match of answer.matchAll(CITATION_PATTERN)) {
    citationIds.push(match[1]);
  }

  const malformedMarkerCount =
    (answer.match(MALFORMED_CITATION_PATTERN) ?? []).length - citationIds.length;
  const uniqueCitationIds = [...new Set(citationIds)];
  const unknownCitationIds = uniqueCitationIds.filter((id) => !sourceById.has(id));
  const missingMetadata: CitationIntegrityReport['missingMetadata'] = [];
  const validatedSourceIds: string[] = [];

  for (const id of uniqueCitationIds) {
    const source = sourceById.get(id);
    if (!source) continue;
    const fields = sourceMetadataGaps(source);
    if (duplicateIds.has(id)) fields.push('uniqueSourceId');
    if (fields.length > 0) missingMetadata.push({ sourceId: id, fields });
    else validatedSourceIds.push(id);
  }

  const limitations = [
    'Reference integrity does not establish source accuracy, independence, or claim-level support.',
    'A source content hash is only a recorded integrity value; this function does not retrieve or re-hash source content.',
  ];
  if (uniqueCitationIds.length === 0) {
    limitations.push('No recognized source citations were found in the answer.');
  }

  const invalid = unknownCitationIds.length > 0 ||
    malformedMarkerCount > 0 || duplicateIds.size > 0;
  const status: CitationIntegrityStatus = invalid
    ? 'invalid'
    : uniqueCitationIds.length === 0
      ? 'ungrounded'
      : missingMetadata.length > 0
        ? 'partial'
        : 'grounded';

  return {
    status,
    citationIds: uniqueCitationIds,
    validatedSourceIds,
    unknownCitationIds,
    malformedCitationCount: Math.max(0, malformedMarkerCount),
    missingMetadata,
    limitations,
  };
}


export interface SourceContentVerification {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
}

/**
 * Re-hashes the exact UTF-8 source snapshot used by a retrieval adapter.
 * Callers must pass the stored snapshot, not newly fetched mutable content.
 */
export function verifySourceContent(
  source: KnowledgeSourceRecord,
  content: string,
): SourceContentVerification {
  const actualSha256 = createHash('sha256').update(content, 'utf8').digest('hex');
  const expectedSha256 = source.contentSha256.toLowerCase();
  return {
    valid: SHA256_PATTERN.test(expectedSha256) && actualSha256 === expectedSha256,
    expectedSha256,
    actualSha256,
  };
}


export interface KnowledgeSourceSnapshotInput {
  id: string;
  title: string;
  locator: string;
  publisher?: string;
  publishedAt?: string;
  retrievedAt: string;
  rightsBasis: string;
  content: string;
}

export interface KnowledgeSourceSnapshot {
  record: KnowledgeSourceRecord;
  content: string;
}

/**
 * Creates provenance metadata from the exact content captured by a trusted
 * retrieval adapter. This function does not fetch URLs or determine copyright
 * status; the adapter must establish lawful access and provide the rights basis.
 */
export function createKnowledgeSourceSnapshot(
  input: KnowledgeSourceSnapshotInput,
): KnowledgeSourceSnapshot {
  const required = [
    ['id', input.id],
    ['title', input.title],
    ['locator', input.locator],
    ['retrievedAt', input.retrievedAt],
    ['rightsBasis', input.rightsBasis],
  ] as const;
  const missing = required.filter(([, value]) => !value.trim()).map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`Knowledge source is missing required fields: ${missing.join(', ')}`);
  }
  if (!/^[A-Za-z0-9._:-]{1,120}$/.test(input.id.trim())) {
    throw new Error('Knowledge source id must use 1–120 citation-safe characters.');
  }
  if (input.title.trim().length > 240 || (input.publisher?.trim().length ?? 0) > 160 ||
      input.locator.trim().length > 2048 || input.rightsBasis.trim().length > 500) {
    throw new Error('Knowledge source metadata exceeds an allowed field length.');
  }
  if (!isValidLocator(input.locator)) {
    throw new Error('Knowledge source locator must use HTTPS or the internal ghost: scheme.');
  }
  if (!isValidTimestamp(input.retrievedAt)) {
    throw new Error('Knowledge source retrievedAt must be a valid timestamp.');
  }
  if (input.publishedAt && !isValidTimestamp(input.publishedAt)) {
    throw new Error('Knowledge source publishedAt must be a valid timestamp when supplied.');
  }
  if (input.content.length === 0) {
    throw new Error('Knowledge source content must not be empty.');
  }
  if (Buffer.byteLength(input.content, 'utf8') > 2_000_000) {
    throw new Error('Knowledge source content exceeds the 2 MB UTF-8 byte limit.');
  }

  const record: KnowledgeSourceRecord = {
    id: input.id.trim(),
    title: input.title.trim(),
    locator: input.locator.trim(),
    publisher: input.publisher?.trim() || undefined,
    publishedAt: input.publishedAt,
    retrievedAt: input.retrievedAt,
    contentSha256: createHash('sha256').update(input.content, 'utf8').digest('hex'),
    rightsBasis: input.rightsBasis.trim(),
  };
  return { record, content: input.content };
}
