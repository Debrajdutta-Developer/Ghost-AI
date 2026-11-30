# GHOST AI — Adaptive Persona & Restricted Cybersecurity Access

Status: architecture specification; implementation is not yet complete.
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

The user requires cybersecurity capabilities to be restricted to a designated institutional audience, not ordinary public users. The user stated that the International Telecommunication Union (ITU) commissioned or ordered this work. This institutional relationship is **user-reported and not independently verified**; repository documentation must not present it as an established ITU contract, endorsement, or authorization until official documentation is reviewed.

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

Before enabling an institutional allowlist, obtain and independently validate the official commissioning/authorization documents and designated organization identity details through an appropriate institutional contact. Do not hardcode personal emails, guessed ITU domains, or organization membership in source code. Store approved tenant IDs and policy configuration in protected server-side configuration.

## Implementation sequence

- [ ] Add deterministic persona classification as a separate server-side module, with unit tests.
- [ ] Pass persona metadata through the provider boundary without changing the chat UI.
- [ ] Add an authorization service and deny-by-default policy for the cybersecurity capability.
- [ ] Add trusted identity-provider integration and organization/tenant membership validation.
- [ ] Add per-tool authorization checks, audit events, revocation, and approval gates.
- [ ] Add tests proving ordinary users cannot access restricted endpoints even if they request or spoof the cybersecurity persona.
- [ ] Perform security review before enabling any institutional access.

## Non-goals

- No separate NEXUS product for this scope.
- No public cybersecurity mode.
- No hidden UI switch as an access-control boundary.
- No claim that ITU has commissioned, approved, or endorsed the system without verifiable documentation.
- No uncontrolled self-modification or self-granted permissions.
