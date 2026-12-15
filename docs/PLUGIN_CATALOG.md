# GHOST AI Plugin Catalog & Integration Policy

This is a curated shortlist for the Plugins workspace. Catalog presence does **not** mean a package is installed, trusted, or executable.

## Plugin architecture

- Protocol: official Model Context Protocol TypeScript SDK.
- Plugin types: built-in tools, remote MCP servers, and OpenAPI-backed connectors.
- Creator flow: describe a plugin → generate a manifest and starter project → validate schemas and permissions → run isolated tests → require owner approval → install.
- Runtime: separate worker/container boundary; never evaluate arbitrary plugin source inside the Express web server.
- Credentials: server-side encrypted vault only; never expose OAuth tokens or API keys to the browser.
- Permissions: explicit least-privilege scopes, per-user grants, outbound-host allowlists, timeouts, quotas, audit events, and revocation.
- Safety: plugin manifests are untrusted input. Validate names, schemas, URLs, scopes, package provenance, and signatures. No automatic installation or execution.

## Curated open-source candidates

| Project | Purpose | License | Proposed use |
|---|---|---|---|
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | MCP server/client foundation | Apache-2.0 / MIT mixed; check individual files | Plugin creation and protocol bridge |
| [Google ARTEMIS](https://github.com/google/artemis) | Natural-language Android automation with a local MCP server | Apache-2.0; review third-party components separately | Candidate device-side test runner; requires an authenticated bridge and an authorized Android device/emulator |
| [ComfyUI](https://github.com/Comfy-Org/ComfyUI) | Image generation and workflow engine | GPL-3.0 | Server-side image provider adapter; review GPL and model licenses |
| [Graphile Worker](https://github.com/graphile/worker) | PostgreSQL jobs and recurring schedules | MIT | Scheduled-task execution against Neon |
| [SeaweedFS](https://github.com/seaweedfs/seaweedfs) | S3-compatible object storage | Apache-2.0 | Optional durable file/image storage service |
| [OpenAlex](https://openalex.org/) | Scholarly discovery API | Public API; terms/rate limits apply | Existing research provider, later exposed as a tool |
| [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) | DOI and publication metadata | Public API; terms/rate limits apply | Existing research provider, later exposed as a tool |
| GitHub / Google Drive | User-authorized project and file integrations | Per-provider / server license terms | Reuse existing cloud-mesh provider grants; do not duplicate OAuth secrets |

## Integration status

- Google ARTEMIS is a local device-side integration candidate only; no runtime or device bridge is configured.
- OpenAlex and Crossref are already part of GHOST AI's research-discovery path.
- GitHub and Google Drive have existing cloud-mesh provider code. That does not imply every write operation is supported.
- ComfyUI, Graphile Worker, and SeaweedFS are candidates only until endpoints, secrets, deployment resources, and tests are configured.
- Do not add GPL/AGPL code to the GHOST AI server bundle without a license review. Prefer calling an independently deployed service over copying its source.

## Deployment constraints

The current Render web service may sleep on an idle/free instance. A scheduled worker must run continuously or use a durable external scheduler; an in-process polling timer is not acceptable for user-visible scheduled tasks. Image generation requires a reachable inference service with GPU capacity; the current Render web service is not an image inference host. For persistent Library files, store metadata in Neon and binary objects in an S3-compatible bucket or an explicitly bounded database storage layer.
