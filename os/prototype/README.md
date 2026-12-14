# GHOST OS Platform Inspector Prototype

A minimal, read-only first implementation of the GHOST OS user-space track.

## Requirements
- Linux host
- Python 3.10+
- No third-party dependencies
- No root privileges

## Run
From the repository root:

```bash
python3 os/prototype/ghostctl.py inspect
python3 os/prototype/ghostctl.py inspect --json
```

## Safety boundary
The inspector reads `/etc/os-release`, `/proc/meminfo`, basic Python platform metadata and root filesystem capacity. It does not invoke shell commands or package managers, modify files, inspect user documents, access secrets, or change boot/kernel/partition settings.

This is a prototype, not an installer, package manager, system daemon or complete OS.
