# GHOST OS — System Architecture

## 1. Design decision

GHOST OS will be a Linux-based platform, not a kernel rewrite. The kernel, drivers, libc, systemd, desktop protocols and established package ecosystems remain the compatibility foundation. GHOST owns the integrated experience and a carefully scoped set of user-space services.

The first release target is a supported x86_64 Linux workstation. ARM64 is a later target after hardware and driver validation. A phone-only development environment is not sufficient to certify a desktop OS image.

## 2. Layer model

| Layer | Foundation / GHOST responsibility |
|---|---|
| Hardware | Upstream Linux drivers, firmware and supported hardware matrix |
| Kernel | Upstream Linux kernel; minimal, reviewable configuration |
| Base OS | A stable Debian/Ubuntu-derived base, systemd, core utilities, package manager |
| Graphics & audio | Wayland, PipeWire, portals; desktop shell chosen after prototype evaluation |
| Compatibility | Native Linux ABI, Debian packages, Flatpak, AppImage, OCI containers |
| GHOST Platform Services | Identity, vault, permission broker, AI bridge, workspace, update/recovery |
| GHOST Shell | Unified desktop experience, settings, search, notifications and app launcher |
| Applications | Existing Linux apps plus optional GHOST-native apps and SDK |

## 3. Service boundaries

### Ghost Identity
- Uses established Linux and web identity standards where possible.
- Supports local accounts and optional enterprise identity providers.
- Device identity is not treated as a substitute for user authentication.
- Private keys are hardware-backed when supported; otherwise use OS-protected storage and state the weaker assurance.
- Identity data is not shared across apps without explicit authorization.

### Ghost Permission Broker
- Apps declare requested capabilities.
- The broker grants narrow, revocable permissions.
- Deny by default for sensitive capabilities.
- Audit grants and revocations without logging secret values.
- Enforce through OS mechanisms (portals, namespaces, cgroups, seccomp, LSMs) where available; a UI prompt alone is not enforcement.

### Ghost Vault
- Integrate with established secret-service interfaces where practical.
- Encrypt secrets at rest and restrict access by app identity.
- Never provide a universal plaintext export API.
- Recovery and key-loss behavior must be designed before production.

### Ghost AI Bridge
- Provider-neutral API for local and remote models.
- Each request declares data sensitivity and whether remote processing is allowed.
- Show users what content leaves the device.
- No model receives credentials, files or application context unless explicitly shared.
- Offline mode must remain functional for core OS operations.

### Ghost Workspace
- Cross-app search and task hand-off using indexed metadata and user-approved content.
- Per-user and per-app isolation.
- No background scraping of private app data.
- Users can inspect, export and delete workspace data.

### Ghost Update & Recovery
- Signed, verifiable updates with staged rollout.
- Atomic or snapshot-based rollback where the selected filesystem supports it.
- Recovery path independent of the running desktop session.
- Publish update provenance and supported rollback windows.

## 4. Compatibility is a release gate

A release cannot be called compatible merely because it boots. Each release must publish:
- hardware and driver matrix;
- package installation and launch tests;
- desktop protocol and accessibility checks;
- filesystem, networking, audio, printing and suspend/resume tests;
- developer toolchain smoke tests;
- regression results against the previous release.

## 5. Security model

- Secure Boot compatibility is preserved; no requirement to disable it.
- Signed packages and update metadata.
- Least privilege, per-app isolation and explicit permissions.
- No root daemon exposed to unauthenticated local or network clients.
- Secrets stay out of logs, crash reports and AI prompts by default.
- Threat model includes malicious apps, compromised updates, local privilege escalation, stolen devices and supply-chain compromise.
- Security claims require independent testing; design intent is not certification.

## 6. Build strategy

Use reproducible image-building tools and upstream packages. Do not fork the kernel or desktop stack until a measured, unavoidable requirement exists. Keep GHOST services modular so they can be installed on an ordinary Linux distribution during early development.
