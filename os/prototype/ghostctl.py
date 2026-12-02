#!/usr/bin/env python3
"""Read-only GHOST OS system inspector prototype.

This tool only reads standard OS metadata. It does not invoke package managers,
change system configuration, access secrets, or require root privileges.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import shutil
from pathlib import Path


def read_os_release() -> dict[str, str]:
    result: dict[str, str] = {}
    path = Path("/etc/os-release")
    try:
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            result[key] = value.strip().strip('"').strip("'")
    except OSError:
        pass
    return result


def read_memory_mib() -> dict[str, int]:
    values: dict[str, int] = {}
    try:
        for line in Path("/proc/meminfo").read_text(encoding="ascii").splitlines():
            key, _, rest = line.partition(":")
            if key in {"MemTotal", "MemAvailable", "SwapTotal", "SwapFree"}:
                amount = rest.strip().split()[0]
                values[key] = int(amount) // 1024
    except (OSError, ValueError, IndexError):
        pass
    return values


def inspect_system() -> dict[str, object]:
    release = read_os_release()
    root = Path("/")
    try:
        disk = shutil.disk_usage(root)
        storage = {
            "total_bytes": disk.total,
            "used_bytes": disk.used,
            "free_bytes": disk.free,
        }
    except OSError:
        storage = {}
    package_managers = {
        name: shutil.which(name) is not None
        for name in ("apt", "apt-get", "dpkg", "dnf", "rpm", "pacman", "zypper", "flatpak")
    }
    return {
        "product": "GHOST OS Platform Inspector",
        "prototype": True,
        "read_only": True,
        "os": {
            "id": release.get("ID", "unknown"),
            "name": release.get("PRETTY_NAME", platform.system()),
            "version": release.get("VERSION_ID", "unknown"),
        },
        "kernel": {
            "system": platform.system(),
            "release": platform.release(),
            "machine": platform.machine(),
        },
        "python": platform.python_version(),
        "cpu_logical_count": os.cpu_count(),
        "memory_mib": read_memory_mib(),
        "root_storage": storage,
        "package_managers_present": package_managers,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only GHOST OS system inspector")
    subparsers = parser.add_subparsers(dest="command", required=True)
    inspect_parser = subparsers.add_parser("inspect", help="inspect basic host metadata")
    inspect_parser.add_argument("--json", action="store_true", help="print machine-readable JSON")
    args = parser.parse_args()

    report = inspect_system()
    if args.json:
        print(json.dumps(report, indent=2, sort_keys=True))
    else:
        print(f"{report['product']} (read-only prototype)")
        print(f"OS: {report['os']['name']}")
        print(f"Kernel: {report['kernel']['release']} ({report['kernel']['machine']})")
        print(f"Logical CPUs: {report['cpu_logical_count'] or 'unknown'}")
        memory = report["memory_mib"]
        if memory:
            print(f"Memory: {memory.get('MemTotal', 'unknown')} MiB total; "
                  f"{memory.get('MemAvailable', 'unknown')} MiB available")
        storage = report["root_storage"]
        if storage:
            print(f"Root filesystem: {storage['free_bytes']} bytes free "
                  f"of {storage['total_bytes']} bytes")
        present = [name for name, found in report["package_managers_present"].items() if found]
        print("Detected package tools: " + (", ".join(present) if present else "none"))
        print("No system changes were made.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
