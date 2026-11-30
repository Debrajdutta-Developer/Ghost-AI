"""Small, dependency-free dataset/model registry primitives.

This registry stores metadata only. It does not publish models, execute code,
or decide that a candidate is production-ready.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from typing import Any


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass(frozen=True)
class DatasetVersion:
    dataset_id: str
    version: str
    manifest_sha256: str
    record_count: int
    approved_by_human: bool
    rights_cleared: bool
    created_at: str


@dataclass(frozen=True)
class ModelCandidate:
    model_id: str
    version: str
    artifact_sha256: str
    dataset_id: str
    dataset_version: str
    benchmark_status: str
    safety_status: str
    release_status: str
    created_at: str


def sha256_file(path: str | Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path: str | Path, value: Any) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(value, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def dataset_version_from_manifest(
    *,
    dataset_id: str,
    version: str,
    manifest_path: str | Path,
    record_count: int,
    approved_by_human: bool,
    rights_cleared: bool,
) -> DatasetVersion:
    return DatasetVersion(
        dataset_id=dataset_id,
        version=version,
        manifest_sha256=sha256_file(manifest_path),
        record_count=record_count,
        approved_by_human=approved_by_human,
        rights_cleared=rights_cleared,
        created_at=utc_now(),
    )


def model_candidate_from_artifact(
    *,
    model_id: str,
    version: str,
    artifact_path: str | Path,
    dataset_id: str,
    dataset_version: str,
    benchmark_status: str = "pending",
    safety_status: str = "pending",
) -> ModelCandidate:
    return ModelCandidate(
        model_id=model_id,
        version=version,
        artifact_sha256=sha256_file(artifact_path),
        dataset_id=dataset_id,
        dataset_version=dataset_version,
        benchmark_status=benchmark_status,
        safety_status=safety_status,
        release_status="candidate_only",
        created_at=utc_now(),
    )


def to_dict(value: DatasetVersion | ModelCandidate) -> dict[str, Any]:
    return asdict(value)
