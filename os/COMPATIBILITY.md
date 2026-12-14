# GHOST OS — Compatibility Contract

## Goal

A user should not have to abandon their existing Linux applications or development habits to use GHOST OS. Compatibility is a tested product promise with a published scope, not an absolute guarantee.

## Initial support tiers

| Tier | Format / interface | Initial policy |
|---|---|---|
| A | Debian packages (.deb) | Primary base-system package format |
| A | Native Linux ELF applications | Support when ABI and library requirements match |
| A | POSIX shell and common GNU/Linux CLI tools | Preserve standard behavior |
| B | Flatpak | Support through upstream Flatpak and portals |
| B | AppImage | Support where FUSE/runtime requirements are met |
| B | OCI containers | Support for isolated developer and service workloads |
| C | RPM packages | Not a first-release promise; evaluate later |
| C | Windows applications | Not a first-release promise; compatibility layer may be optional |
| C | macOS applications | Not a target |

## Compatibility rules

1. Do not replace standard paths, commands or protocols without a documented migration path.
2. Avoid custom forks of glibc, systemd, Wayland, D-Bus or common developer tools.
3. Do not silently modify user configuration during installation.
4. Package managers must remain usable through standard CLI interfaces.
5. GHOST services must be optional where possible and must not break ordinary Linux applications when disabled.
6. A compatibility regression blocks release until fixed or explicitly documented.

## Test matrix

Each release candidate should test:
- install, update, remove and rollback of packages;
- launching common desktop applications;
- browser, office, media, archive and developer workflows;
- USB storage, Bluetooth, Wi-Fi, audio, webcam, display scaling and printers on declared hardware;
- Python, Node.js, Java, Rust, Go and C/C++ build workflows;
- Flatpak permissions and portal behavior;
- suspend/resume, multi-monitor and accessibility;
- offline login and offline operation of core system functions.

## Reporting

Publish exact device model, hardware IDs, package version, kernel version, reproduction steps and logs with sensitive data removed. Do not label untested devices as supported.
