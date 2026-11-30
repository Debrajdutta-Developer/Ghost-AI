# GHOST AI — Adaptive Persona & Restricted Cybersecurity Access

Status: partial implementation on main; real identity-provider onboarding, durable audit storage, human approval workflow, and independent security review remain incomplete.
Date: 2026-11-30

## Product/UI invariant

The existing chat interface is frozen. Do not add persona selectors, mode tabs, dropdowns, badges, or new composer controls. Users continue using the current chat, attachment, voice, and send controls.

## Adaptive persona routing

GHOST AI remains one unified intelligence core. A server-side task router selects an operating style from the user's natural-language request and task context.

| Detected task | Operating persona |
| --- | --- |
| Everyday conversation | Conversational |
| Learning, teaching, explanations | Professor / Tutor |
| Visual, product, or interface design | Designer |
| Scientific inquiry and literature work | Researcher |
| Programming and software engineering | Developer |
| Authorized defensive security work | Cybersecurity Research |

Routing affects response style and capability selection. It is not an authorization mechanism. Cybersecurity-related keywords take precedence over ordinary task routing. Users do not select a persona in the UI.

## Restricted cybersecurity access

The user requires cybersecurity capabilities to be restricted to a designated institutional audience, not ordinary public users. The project is governed by confidential institutional requirements. Do not publish the institution's name, personnel names, identifying documents, contact details, or identifying metadata in public repository content. The institution's identity and mandate are not independently verified by this repository.

### Implemented server-side controls

1. Cybersecurity requests are denied by default.
2. The API accepts no client-supplied authorization reference, tenant ID, or boolean as proof of access.
3. An optional OAuth 2.0 RFC 7662 token-introspection adapter is wired into the protected AI analysis route.
4. The server validates an active token, exact issuer, configured audience, subject, issue time, expiry, maximum one-hour lifetime, tenant ID, and required scope.
5. Tenant membership is checked against a server-only environment allowlist.
6. Introspection occurs on every protected request. No access-token cache is used, so the identity provider's active/revocation decision is rechecked each time.
7. Introspection failures, malformed claims, missing credentials, disallowed tenants, missing scopes, and audit-sink failures deny access.
8. Audit events are structured and pseudonymize subject and tenant identifiers with keyed HMAC-SHA-256. Access is granted only after the configured external audit service acknowledges the event. The service itself must be independently assessed for durable, append-only retention and access controls.
9. The current protected capability is read-only defensive research with the scope `ghost:cybersecurity:read`. There are no privileged execution tools enabled by this adapter.

### Required server environment

The following variables are optional as a group. If any is configured, all are required, including the external audit endpoint and its bearer token. Real values must be stored only in the hosting provider's server-side environment settings, never in source control or browser variables.

- `GHOST_INSTITUTIONAL_INTROSPECTION_URL` — HTTPS RFC 7662 introspection endpoint
- `GHOST_INSTITUTIONAL_CLIENT_ID` — confidential server client ID
- `GHOST_INSTITUTIONAL_CLIENT_SECRET` — confidential server client secret
- `GHOST_INSTITUTIONAL_ISSUER` — exact expected issuer
- `GHOST_INSTITUTIONAL_AUDIENCE` — exact expected API audience
- `GHOST_INSTITUTIONAL_TENANT_ALLOWLIST` — comma-separated approved tenant IDs
- `GHOST_INSTITUTIONAL_AUDIT_URL` — HTTPS endpoint that durably records access events and acknowledges successful storage
- `GHOST_INSTITUTIONAL_AUDIT_TOKEN` — server-only credential for the audit service

The audit endpoint must return a successful 2xx response only after the event is durably accepted. Audit delivery has a five-second timeout; a timeout or non-2xx response denies access. The application pseudonymizes subject and tenant IDs before sending events. The application cannot independently prove the audit service's storage guarantees, so that service requires separate review.\n\nThe introspection response must provide `active`, `sub`, `iss`, `aud`, `exp`, `iat`, `tenant_id`, and `scope`. The required scope is `ghost:cybersecurity:read`. Tokens must expire within one hour. These are integration requirements, not claims that any real identity provider has already been connected.

## Remaining security requirements

1. Configure and independently validate the actual institutional identity provider and tenant identifiers through an authorized channel. Do not put confidential identity details in this repository.
2. Replace stdout audit logging with durable, access-controlled, append-only storage and operational alerting. Production access must remain disabled until this exists.
3. Apply the same authorization guard to every future protected tool or route. A request-level check on the current analysis route does not automatically secure future endpoints.
4. Add explicit human approval workflows before any consequential operation. The current implementation exposes no such operation and must not be extended to one without an approval gate.
5. Add an operational revocation procedure with tested provider-side token deactivation and emergency tenant disablement.
6. Complete independent security review and integration testing before enabling real institutional access.

## Implementation sequence

- [x] Add deterministic persona classification and unit tests.
- [x] Pass persona metadata through the provider boundary without changing the chat UI.
- [x] Add a deny-by-default cybersecurity capability gate.
- [x] Add a generic RFC 7662 introspection adapter and server-side tenant allowlist.
- [x] Add issuer, audience, scope, expiry, active-token, and fail-closed tests.
- [x] Add API tests proving disallowed tenants cannot reach the AI provider.
- [x] Add structured pseudonymous access-decision events and require external audit acknowledgement before granting access.
- [ ] Configure and validate the real institutional identity provider.
- [ ] Provision and independently validate the external append-only audit service and operational alerting.
- [ ] Apply authorization to every future privileged tool and route.
- [x] Add a server-side human-approval state-machine foundation with separation of duties, expiry, payload binding, one-time consumption, and hash-chained audit events.\n- [ ] Implement a transactional production repository and independently anchored durable audit storage.
- [ ] Complete independent security review before enabling institutional access.

## Non-goals

- No separate product or public cybersecurity mode.
- No client-side switch as an access-control boundary.
- No hardcoded personal email, guessed organization domain, or public tenant identifier.
- No claim of institutional commissioning, approval, or endorsement without independently verified evidence.
- No uncontrolled self-modification, self-granted permissions, unauthorized access, or autonomous offensive actions.


Approval foundation note: see `HUMAN_APPROVAL_AND_DURABLE_AUDIT.md`. The current in-memory repository is test-only; no approval HTTP route or privileged execution tool is enabled. Production access remains disabled until the transactional store, real identity provider, external audit retention, and independent review gates are complete.
