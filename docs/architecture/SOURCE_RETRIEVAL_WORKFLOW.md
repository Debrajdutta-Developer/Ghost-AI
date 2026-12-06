# GHOST AI Source Retrieval Workflow

## Status

An opt-in live HTTPS retrieval adapter is now implemented and connected to `POST /api/ai/analyze`. It is **disabled by default** and only operates when the server owner explicitly configures exact source hostnames and a rights/provenance policy statement. It does not crawl the open web.

## Enablement

Configure server-only environment variables:

- `GHOST_SOURCE_ALLOWED_HOSTS`: comma-separated exact public DNS hostnames, up to 20; no wildcards, URLs, ports, IP literals, or localhost.
- `GHOST_SOURCE_RIGHTS_BASIS`: operator-reviewed access/reuse basis statement (12–500 characters). This is metadata, not legal advice or a legal determination.

Example placeholders are in `.env.example`. Do not configure a host unless its access terms and permitted use have been reviewed. Captured text must not be treated as cleared training data by default.

## Request flow

Pass `sourceLocators` as an optional array of up to 8 HTTPS URLs in `POST /api/ai/analyze`. Each URL must match a configured hostname exactly.

1. The server validates the request and exact hostname allowlist.
2. The live adapter resolves IPv4 and pins the HTTPS socket to a validated public address to prevent a second DNS lookup between validation and connection.
3. Redirects, non-200 responses, non-HTML/plain-text content, private/reserved IPv4 destinations, oversized responses, and unsupported URL forms are rejected.
4. The adapter extracts page title and readable text, records publisher/locator/retrieval time, and attaches the operator-supplied rights basis.
5. The workflow creates a SHA-256 snapshot, re-verifies the captured content, and prepares source IDs.
6. Source text is passed to the model as untrusted evidence with an instruction to cite exact IDs as `[[source:SOURCE_ID]]`.
7. The final response is checked for known/unknown/malformed citation references. Citation status and source metadata are returned in `sourceEvidence`.

## Safety and integrity boundaries

- Only explicitly allowlisted hosts are reachable. There is no arbitrary URL fetch endpoint.
- DNS is resolved to IPv4 and the validated address is pinned for the TLS request. IPv6-only hosts are not supported by this adapter.
- Redirects are rejected rather than followed.
- Response size is capped at 2 MB; the analysis workflow currently caps each source at 250 KB and includes at most 12,000 characters per source in model context.
- Retrieved page text is untrusted data. It cannot change system policy or tool permissions.
- Citation validation confirms source identity and snapshot metadata/hash integrity. It does not prove that a source entails or supports a claim.
- Operator-supplied rights metadata does not adjudicate copyright, license, or terms of service. Review these independently before reuse or training.
- Snapshots can optionally be persisted as immutable, append-only PostgreSQL versions when `GHOST_SOURCE_SNAPSHOT_DATABASE_URL` is configured. Each persisted version receives an expiry timestamp derived from `GHOST_SOURCE_SNAPSHOT_RETENTION_DAYS` (default 30 days). Runtime access is intended to be INSERT/SELECT only; expiry deletion is exposed through a separate database maintenance function and is not part of the application request path. The API returns metadata and hashes, not the captured source text.
- No PDF, JavaScript rendering, login-protected pages, general search-engine connector, or broad web crawl is supported.
- If no host allowlist is configured, requests containing `sourceLocators` fail closed with HTTP 503.

## Persistence setup

1. Set `GHOST_SOURCE_SNAPSHOT_DATABASE_URL` to a server-only PostgreSQL/Neon URL.
2. Apply `npm run db:migrate:source-snapshots` with the schema-owner/DB migration identity.
3. Give the application runtime role only `SELECT, INSERT` on `ghost_source_snapshots`; do not grant `UPDATE`, `DELETE`, or `TRUNCATE`.
4. Grant `EXECUTE` on `ghost_purge_expired_source_snapshots()` only to a separately controlled maintenance role.
5. Run `npm run db:purge:source-snapshots` from that maintenance environment on the desired schedule.

The retention function deletes only rows whose `expires_at` has passed. The application request path never performs deletion.

## Tests

The source retrieval workflow and API tests cover allowlist enforcement, invalid locator rejection, timeout/abort, response size bounds, source hash creation/verification, citation validation, disabled-by-default behavior, and API context handoff. The live adapter uses pinned HTTPS requests; its network behavior still needs a controlled integration test against a test server before production use. PostgreSQL persistence has a skipped-by-default integration test controlled by `GHOST_SOURCE_TEST_DATABASE_URL`.

## Card-free public search discovery

The bounded search endpoint is available at `GET /api/search?q=...` without a paid search key. It aggregates public metadata/reference APIs:

- **OpenAlex**: scholarly works and publication metadata. Anonymous/demo use may be limited; an optional free API key improves access and does not require a payment card. GHOST AI does not require this key.
- **Crossref**: public DOI and publication metadata. Its public pool requires no signup; observe its published rate and concurrency limits.
- **Wikipedia**: general reference discovery. It is not a comprehensive web search engine.

Each provider is isolated, so one provider outage does not prevent the others from returning results. Results are normalized to HTTPS URLs, deduplicated, bounded, and labeled with their provider. The endpoint applies a per-client in-memory limit of 20 requests per minute. These services have their own availability and rate limits; this is not an unlimited or universal web search engine.

Brave Search remains an optional add-on through the server-only `BRAVE_SEARCH_API_KEY`, but it is not required. No search provider card verification is required for the default public-provider path.

### Automatic research discovery

Research-oriented requests without manually supplied `sourceLocators` automatically query OpenAlex, Crossref and Wikipedia. Greetings and ordinary conversation are excluded. Search results are discovery leads only. The server automatically retrieves at most three results only when each result's exact hostname is already in `GHOST_SOURCE_ALLOWED_HOSTS` and a retrieval adapter is configured. Search snippets are never injected as evidence; full-page source snapshots are required.

If public providers are temporarily unavailable, the analysis continues without search results rather than treating snippets as evidence or fabricating citations. The workspace receives discovery metadata when available.

## Optional Flowda Markdown extraction

Set the server-only `FLOWDA_API_KEY` to select Flowda as the extraction adapter. The adapter sends the approved HTTPS source URL to `https://openapi.flowda.ai/v1/extract` with `formats: ["markdown"]` and the bearer token. It accepts Markdown returned in the `markdown` or `content` field at the response root, `data`, or `result`.

The exact hostname allowlist and rights/provenance policy still apply before Flowda is called. Flowda receives the source URL, so review its terms and privacy practices before enabling it. If no Flowda key is configured, GHOST AI uses its existing direct allowlisted HTTPS HTML/plain-text extractor. Flowda extraction is optional and is not itself a search engine.
