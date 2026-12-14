# GHOST OS

> A Linux-based computing ecosystem designed for compatibility first, native integration second.

GHOST OS is the planned operating-system platform in The Ghost ecosystem. It is **not** a Linux replacement and will not begin as a new kernel or a distribution that breaks existing software. The first implementation is a user-space platform layer that can run on a supported Linux distribution, then mature into a reproducible, installable OS image.

## Product contract

1. Existing Linux applications and workflows remain usable wherever their upstream runtime requirements are met.
2. Compatibility is tested and published; it is never assumed.
3. Native GHOST applications may opt into additional platform capabilities through explicit, user-controlled permissions.
4. No app receives ambient access to files, identity, microphone, camera, network, credentials, or AI context.
5. Linux upstream components are reused and contributed to rather than silently forked.
6. The base OS remains useful with GHOST AI and all cloud services offline.

## Compatibility strategy

- Linux kernel and standard hardware drivers.
- systemd, D-Bus, Wayland, PipeWire and standard Linux desktop interfaces.
- Existing Debian packages initially; Flatpak and AppImage support as appropriate.
- OCI containers for isolated developer and service workloads.
- POSIX shell, common GNU utilities, Python, Node.js, Rust, Go and standard toolchains.
- No promise that every Windows/macOS application or every Linux binary will work; document hardware, ABI and packaging limits.

## Native GHOST advantages

GHOST-native apps can request capabilities from platform services:
- **Ghost Identity:** device-bound identity and passkey-backed sign-in, with user consent.
- **Ghost Vault:** encrypted credential and secret storage; secrets are never exposed to unrelated apps.
- **Ghost Permissions:** clear per-app permissions and revocation.
- **Ghost AI Bridge:** local or remote AI providers behind a consent and data-classification boundary; no silent upload.
- **Ghost Workspace:** cross-app tasks, search and hand-off using explicitly shared content.
- **Ghost Update & Recovery:** signed updates, rollback and recovery status.
- **Ghost Developer Kit:** stable SDK, CLI, APIs and compatibility test suite.

These are planned capabilities, not claims of current implementation.

## Architecture

See:
- [System architecture](ARCHITECTURE.md)
- [Compatibility contract](COMPATIBILITY.md)
- [Phased roadmap](ROADMAP.md)

## First engineering milestone

Build a distro-independent **GHOST Platform Layer** on top of an existing Linux installation. Start with a read-only system inspector and a capability/permission API; do not modify boot, partitions, kernel, Secure Boot, or user data in the initial prototype.

## Current status

**Design baseline — not yet a bootable OS image.** The repository currently contains the GHOST AI application and its research components. GHOST OS is being started as a separate architecture and implementation track inside this repository until a dedicated repository is created.
