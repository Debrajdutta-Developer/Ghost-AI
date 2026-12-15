# Google ARTEMIS integration — GHOST AI

Status: catalogued candidate; not installed or executable from GHOST AI.

## Official project

- Repository: https://github.com/google/artemis
- License: Apache-2.0 (review third-party components and their licenses separately).
- Purpose: natural-language Android automation and mobile application testing.
- Interface: ARTEMIS provides a local MCP server and a Python client. Its MCP tools include task execution, task status, device-state inspection, trace inspection, and diagnostics.

## Correct integration boundary

ARTEMIS is not an LLM, model API, hosted agent, or cloud Android emulator. It is a device-side automation runtime.

GHOST AI currently runs as a hosted web application. A hosted Render service cannot directly access a phone behind a user's private network. Therefore, adding ARTEMIS to the catalog does not mean GHOST AI can already control a phone.

The intended topology is:

1. GHOST AI creates a proposed mobile-test task.
2. The authenticated owner explicitly approves the task and the target device.
3. A separately installed local ARTEMIS host receives the bounded task through an authenticated bridge.
4. ARTEMIS runs on an authorized Android device or emulator.
5. The bridge returns a structured result, trace reference, and diagnostics to GHOST AI.
6. GHOST AI stores an audit event and presents the result; it does not treat screenshots or UI text as trusted instructions.

## Prerequisites and constraints

- A trusted host that can run ARTEMIS and its Python dependencies.
- An Android device with ADB debugging enabled and authorized, or an Android emulator.
- A compatible model-provider configuration for the ARTEMIS runtime.
- A secure, owner-approved bridge between the hosted GHOST AI application and the local ARTEMIS host.

The device-side host is not currently configured for this project. The GHOST AI deployment must not assume that the user's phone is continuously online or remotely reachable.

## Security requirements before enabling execution

- Use a dedicated, authenticated device bridge; never expose an unauthenticated MCP or device-control port to the public internet.
- Bind every task to the authenticated GHOST AI owner and a specifically selected device.
- Require explicit confirmation before each task that can interact with apps or account data.
- Use test accounts and a dedicated test device/profile; do not automate personal banking, payment, identity, or other sensitive apps.
- Restrict tasks to approved app packages and bounded test scenarios.
- Add request signing, replay protection, strict input validation, rate limits, timeouts, task cancellation, and immutable audit events.
- Keep model credentials and bridge secrets on the trusted host or server-side vault; never put them in browser code, URLs, logs, or Git.
- Return only sanitized task status and approved artifacts; do not upload full device screenshots or logs by default.
- Verify ARTEMIS and all third-party dependencies before deployment; do not vendor its source into the GHOST AI server bundle.

## Current implementation state

- Added to the GHOST AI Apps & Integrations directory as **planned**.
- Added to the curated plugin catalog as **requires operator setup**.
- Official repository and license are recorded.
- No ARTEMIS source code is copied into GHOST AI.
- No MCP connection, device bridge, device-control API, credentials, or deployment has been configured.
- Production behavior is unchanged.

## Upstream references

- https://github.com/google/artemis
- https://github.com/google/artemis/blob/main/mcp_server/README.md
- https://github.com/google/artemis/blob/main/README.md
