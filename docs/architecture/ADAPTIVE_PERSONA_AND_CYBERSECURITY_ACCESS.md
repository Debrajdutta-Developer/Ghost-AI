# GHOST AI — Adaptive Persona & Restricted Cybersecurity Access

Status: partial implementation on main; institutional identity integration and security review remain incomplete.
Date: 2026-11-30

## Product/UI invariant

The existing chat interface is frozen. Do not add persona selectors, mode tabs, dropdowns, badges, or new composer controls. Users continue using the current chat, attachment, voice, and send controls.

## Adaptive persona routing

GHOST AI remains one unified intelligence core. A server-side task router selects an operating style from the user's natural-language request and relevant conversation context.

| Detected task | Operating persona |
| --- | --- |
| Everyday conversation | Conversational |
| Learning, teaching, explanations | Professor / Tutor |
| Visual, product, or interface design | Designer |
| Scientific inquiry and literature work | Researcher |
| Programming and software engineering | Developer |
| Authorized defensive security work | Cybersecurity Research |

Routing is an aid to response style and capability selection, not an authorization mechanism. Ambiguous requests remain in ordinary conversational mode or receive a concise clarification. Users do not need to select a mode.

## Restricted cybersecurity access

The user requires cybersecurity capabilities to be restricted to a designated institutional audience, not ordinary public users. The project is governed by confidential institutional requirements. Do not publish the institution's name, the names of its personnel, identifying documents, contact details, or other identifying metadata in public repository content. The institution's identity and mandate are not independently verified by this repository.

Required design:

1. Deny access by default. A persona classification, prompt, email-domain match, or client-side flag must never grant access.
2. Authenticate users through a trusted identity provider and verify membership in an explicitly configured organization/tenant allowlist.
3. Require a server-validated authorization grant with subject, organization, permitted capability scopes, issue/expiry times, and revocation status.
4. Enforce authorization on every protected API/tool invocation, not only when the chat request begins.
5. Use least-privilege scopes. Separate read-only defensive analysis, lab simulation, and any other approved functions.
6. Keep security work limited to authorized defensive research, detection, hardening, incident analysis, and isolated lab validation. No unauthorized access, malware deployment, or autonomous attacks.
7. Require human approval for consequential actions. Run permitted experiments in isolated, disposable environments.
8. Record tamper-resistant audit events for identity, authorization decision, requested capability, target/lab identifier, approval, execution outcome, and timestamp. Never log secrets.
9. Provide immediate revocation and short-lived credentials. Fail closed if identity, policy, or authorization services are unavailable.
10. Keep the ordinary chat UI unchanged. Unauthorized users receive a plain access-denied response without exposing restricted capability details.

## Required institutional onboarding evidence

Before enabling an institutional allowlist, obtain and independently validate the required authorization evidence and designated organization identity details through an appropriate authorized channel. Do not hardcode personal emails, guessed organization domains, or organization membership in source code. Keep identifying evidence out of the public repository. Store approved tenant IDs and policy configuration only in protected server-side configuration.

## Implementation sequence

- [x] Add deterministic persona classification as a separate server-side module, with unit tests.
- [x] Pass persona metadata through the provider boundary without changing the chat UI.
- [x] Add a deny-by-default cybersecurity capability gate in the server orchestrator. This is not yet a complete institutional authorization service.
- [ ] Add trusted identity-provider integration and organization/tenant membership validation.
- [ ] Add per-tool authorization checks, audit events, revocation, and approval gates.
- [x] Add tests proving unauthenticated requests and client-supplied authorization-looking fields cannot access the restricted API.
- [ ] Perform security review before enabling any institutional access.

## Current implementation boundary\n\nThe server now infers conversational, tutor, designer, researcher, developer, and cybersecurity-research personas without adding UI controls. Persona metadata is passed through the provider request boundary. Cybersecurity-related prompts and the cybersecurity research domain are denied by default because no trusted institutional identity middleware or verified tenant grant is wired into this server yet. Client-supplied authorization references, flags, and tenant claims are ignored. A typed internal grant contract exists for future integration, but it is not an identity provider and must not be treated as proof of institutional access.\n\nThe ordinary AI path remains available. No cybersecurity request reaches the model provider until a separately reviewed trusted identity integration is implemented.\n\n## Non-goals

- No separate NEXUS product for this scope.
- No public cybersecurity mode.
- No hidden UI switch as an access-control boundary.
- Do not claim institutional commissioning, approval, or endorsement without independently verified authorization evidence.
- No uncontrolled self-modification or self-granted permissions.
