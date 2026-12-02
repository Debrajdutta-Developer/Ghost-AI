# GHOST OS — Engineering Roadmap

This roadmap is milestone-based, not a promise of delivery dates. Each phase must pass its exit criteria before the next phase is treated as complete.

## Phase 0 — Architecture and risk baseline
- [x] Establish Linux-first, compatibility-first product contract.
- [x] Define platform layers and native GHOST capability boundaries.
- [x] Define compatibility tiers and release gates.
- [ ] Select base distribution and desktop shell using a documented comparison.
- [ ] Create threat model and software bill of materials policy.

**Exit:** reviewed architecture, selected base, reproducible development environment.

## Phase 1 — Safe user-space prototype
- [x] Add a dependency-free, read-only system inspector prototype (`os/prototype/ghostctl.py`); runtime validation on a real Linux host is still pending.
- [ ] Create a GHOST service supervisor/health endpoint without replacing systemd.
- [ ] Define versioned local IPC API and capability manifest.
- [ ] Implement permission-broker prototype with deny-by-default behavior.
- [ ] Add unit tests and a VM test guide.

**Exit:** installable user-space prototype that does not change bootloader, partitions, kernel or existing user data.

## Phase 2 — Platform services
- [ ] Ghost Identity integration with local account/session boundaries.
- [ ] Ghost Vault integration with established secret-service APIs.
- [ ] Ghost AI Bridge with local/remote policy and explicit data-sharing consent.
- [ ] Workspace indexing with per-user and per-app boundaries.
- [ ] Signed package and update metadata verification.

**Exit:** threat-model review and automated isolation/permission tests.

## Phase 3 — Desktop experience
- [ ] Select and integrate a desktop shell without breaking standard Linux desktop conventions.
- [ ] GHOST settings, launcher, search, notifications and accessibility.
- [ ] Native app SDK and reference application.
- [ ] Compatibility suite for existing Linux applications.

**Exit:** daily-use workstation image with published compatibility results.

## Phase 4 — Reproducible OS image
- [ ] Build reproducible x86_64 image from upstream components.
- [ ] Secure Boot-compatible signing and update design.
- [ ] Snapshot/rollback and recovery workflow.
- [ ] Hardware matrix, installer safety review and independent security review.

**Exit:** tested release candidate; no claim of production readiness without independent review.

## Phase 5 — Ecosystem
- [ ] App catalog and signed distribution pipeline.
- [ ] Developer SDK, documentation and long-term support policy.
- [ ] Enterprise identity and fleet management integrations.
- [ ] ARM64 support after device/driver validation.

## Non-goals for the first release

- Rewriting the Linux kernel.
- Claiming compatibility with every Linux/Windows/macOS application.
- Disabling Secure Boot or asking users to bypass OS security.
- Installing to disks or changing boot configuration from an early prototype.
- Requiring GHOST AI, cloud connectivity or a GHOST account for basic OS use.
