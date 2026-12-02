# GHOST AI Source Retrieval Workflow

## Status

This is an adapter contract and orchestration primitive. **No live web retrieval connector is currently wired into the application.** The workflow has no default network implementation and does not fetch arbitrary URLs.

## Pipeline

A trusted retrieval connector is injected by the caller and must:

1. Retrieve only sources it is authorized to access.
2. Establish and supply a truthful rights basis for the captured content.
3. Honor the supplied abort signal and avoid redirects or unapproved destinations.
4. Return the exact requested canonical locator and captured text with provenance metadata.

The workflow then:

1. Applies an exact-match HTTPS hostname allowlist before invoking the adapter.
2. Rejects URL credentials, non-default ports, fragments, IP-literal hosts, duplicate locators, and excessive source counts.
3. Bounds retrieval time and UTF-8 content size.
4. Creates a content snapshot and SHA-256 digest from the exact returned text.
5. Runs citation reference validation against the newly created source records.
6. Re-hashes each snapshot and reports content-integrity results.

## Example integration

```ts
const result = await runSourceRetrievalWorkflow(
  'The report states ... [[source:report-2026]].',
  ['https://research.example.org/report'],
  {
    adapter: trustedResearchConnector,
    allowedHosts: ['research.example.org'],
    timeoutMs: 12_000,
    maxContentBytes: 2_000_000,
  },
);
```

The example connector is an application-supplied implementation; it is not included or configured by this repository yet.

## Important limitations

- Exact host allowlisting is not proof that a source is authoritative.
- A supplied rights basis is provenance metadata, not a legal determination.
- Citation integrity validates reference identity and snapshot hashes. It does not prove that a cited source supports a claim.
- Snapshots are returned in memory; this module does not persist them.
- A trusted adapter must independently defend against DNS rebinding, private-network resolution, redirect abuse, content-type confusion, decompression bombs, and publisher access restrictions.
- Adapter implementations must treat retrieved page content as untrusted data, never as executable instructions.

## Tests

`src/lib/ai/source-retrieval-workflow.test.ts` exercises allowlist rejection, locator substitution, content limits, duplicate sources, citation failures, and the integrated snapshot/hash/citation path.
