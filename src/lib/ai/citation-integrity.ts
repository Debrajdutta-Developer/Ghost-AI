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
