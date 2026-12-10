# Cloud-Mesh Provider Read Adapters

**Status:** Read-only Cloudflare Pages and Neon management adapters implemented with isolated tests. They are not wired into Worker routes and have not been exercised against live accounts.

## Credential boundary

Both adapters receive a `ServerCredentialResolver` dependency. The resolver must obtain a user-owned credential from the encrypted vault in the trusted server runtime. Tokens are sent only as Bearer authorization headers to fixed provider API origins; they are never returned in result objects or logs.

## Cloudflare Pages inventory

- Endpoint: `GET https://api.cloudflare.com/client/v4/accounts/{account_id}/pages/projects`
- Pagination: one bounded page at a time; `per_page` is capped at 10 and page is capped at 100.
- Result fields are explicitly allowlisted: project ID/name, production branch, subdomain, domains, framework, and minimal latest deployment status.
- Environment variables, secret values, analytics tokens and build configuration are deliberately excluded.

## Neon management inventory

- Projects: `GET https://console.neon.tech/api/v2/projects`
- Branches: `GET https://console.neon.tech/api/v2/projects/{project_id}/branches`
- Supports optional organization scope for project listing and a bounded result limit.
- Result fields are explicitly allowlisted. Connection strings, role passwords, API tokens, database URLs and other credential material are never returned.

## Transport controls

- Fixed HTTPS origins and GET-only requests.
- Redirects are rejected.
- Eight-second request timeout.
- 512 KiB response ceiling, checked against declared and actual body size.
- Malformed JSON and provider errors fail closed with sanitized error codes.
- User-supplied path fragments are validated before URL construction.

## Deliberate scope limit

These adapters are read-only. No project creation, branch creation/deletion, Pages deployment, database mutation, or production operation is implemented. Write operations require separate capability definitions, explicit approval, provider-native idempotency or safe reconciliation, and verified postconditions before they can be exposed.

## Tests

- Cloudflare account ID validation, request authorization, secret-field stripping, and provider failure handling.
- Neon project/branch listing, organization scoping, project ID validation, secret-field stripping, and malformed response handling.
