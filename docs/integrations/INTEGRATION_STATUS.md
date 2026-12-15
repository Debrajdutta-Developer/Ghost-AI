# GHOST AI — Integrations status

Last reviewed: 2026-12-15

This document distinguishes shipped connection code from owner-authorized live connections. A directory card is not proof that a provider is connected.

## Connection foundation already present

| Provider | Application capability | Current limitation |
|---|---|---|
| GitHub | OAuth/PKCE and read-only profile capability | Live owner consent and repository-scoped access verification remain pending. |
| Google Drive | OAuth/PKCE and app-created backup inventory capability | Live owner consent and backup round-trip remain pending. |
| Cloudflare | Owner-supplied API token connection and read-only Pages project capability | Requires an owner-issued least-privilege token and live verification. |
| Neon | Owner-supplied API key connection and read-only project capability | Requires an owner-issued least-privilege key and live verification. |

## Not yet implemented in the GHOST AI application

- Gmail: no GHOST AI OAuth flow or mailbox API routes yet.
- Google Calendar: no GHOST AI OAuth flow or calendar API routes yet.
- Render: no GHOST AI provider adapter; the Render dashboard remains an external management surface.
- Google ARTEMIS: listed as an integration candidate only. No ARTEMIS runtime is installed, no MCP connection is configured, and no device-control action is exposed in GHOST AI. ARTEMIS runs on a local device host and requires an authorized Android device or emulator; a secure, owner-approved bridge is a prerequisite.
- General MCP/plugin marketplace: capability registry and provider execution foundations exist, but a user-facing marketplace, per-tool consent UX and complete plugin lifecycle are not finished.

## Workspace feature status

- Chat and conversation history: implemented in the current browser workspace.
- Research, hypotheses, experiments, evidence, discoveries and verification: existing research modules.
- Theme and AI provider settings: implemented.
- File/image/video ingestion: partial; do not represent it as full ChatGPT parity.
- Voice: not verified as implemented.
- Cross-device cloud conversation sync and user-controlled long-term memory: not verified as implemented.

## Security requirements for future integrations

- Use provider OAuth with state and PKCE where supported.
- Request the minimum scopes required for the feature.
- Store refresh/access credentials only in the server-side encrypted vault.
- Bind every grant and operation to the authenticated owner.
- Treat provider content as untrusted input.
- Start with read-only capabilities; require explicit confirmation for email sending, calendar writes, repository writes, deployments or database mutations.
- Provide disconnect, revocation guidance, audit events, timeouts, quotas and safe error messages.
- Never expose credentials in browser bundles, URLs, logs, Git history or support output.
