import json
from pathlib import Path

from ghost_ai.learning.registry import (
    dataset_version_from_manifest,
    model_candidate_from_artifact,
    to_dict,
)


def test_dataset_version_records_manifest_hash_and_release_gate(tmp_path: Path) -> None:
    manifest = tmp_path / "manifest.json"
    manifest.write_text(json.dumps({"records": ["a", "b"]}), encoding="utf-8")

    version = dataset_version_from_manifest(
        dataset_id="ghost-training",
        version="0.1.0",
        manifest_path=manifest,
        record_count=2,
        approved_by_human=True,
        rights_cleared=True,
    )

    assert version.manifest_sha256
    assert version.record_count == 2
    assert version.approved_by_human is True
    assert version.rights_cleared is True


def test_model_candidate_is_never_auto_promoted(tmp_path: Path) -> None:
    artifact = tmp_path / "model.json"
    artifact.write_text("candidate", encoding="utf-8")

    candidate = model_candidate_from_artifact(
        model_id="ghost-student",
        version="0.1.0",
        artifact_path=artifact,
        dataset_id="ghost-training",
        dataset_version="0.1.0",
        benchmark_status="passed",
        safety_status="passed",
    )

    assert candidate.release_status == "candidate_only"
    assert to_dict(candidate)["artifact_sha256"]
