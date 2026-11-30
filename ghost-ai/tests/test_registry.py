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


def test_pipeline_wires_manifest_benchmark_and_registry(tmp_path: Path) -> None:
    from ghost_ai.learning.cli import pipeline_command

    dataset = tmp_path / "dataset.jsonl"
    rows = [
        {
            "record_id": f"r{i}",
            "text": text,
            "label": label,
            "source": "synthetic",
            "license_id": "synthetic",
            "consent_granted": True,
            "rights_cleared": True,
            "verified": True,
            "human_approved": True,
            "split": split,
        }
        for i, (text, label, split) in enumerate(
            [
                ("teach algebra clearly", "tutoring", "train"),
                ("explain fractions to a student", "tutoring", "train"),
                ("write python code for a parser", "coding", "train"),
                ("debug a python function", "coding", "train"),
                ("compare two research hypotheses", "research", "train"),
                ("summarize research evidence", "research", "train"),
                ("teach geometry", "tutoring", "validation"),
                ("debug javascript", "coding", "validation"),
                ("analyze research evidence", "research", "validation"),
                ("tutor equations", "tutoring", "test"),
                ("code a web parser", "coding", "test"),
                ("research a scientific claim", "research", "test"),
            ]
        )
    ]
    dataset.write_text(
        "\n".join(json.dumps(row) for row in rows) + "\n",
        encoding="utf-8",
    )

    output_dir = tmp_path / "pipeline"
    assert pipeline_command(str(dataset), str(output_dir)) == 0

    manifest = json.loads((output_dir / "dataset-manifest.json").read_text(encoding="utf-8"))
    benchmark = json.loads((output_dir / "benchmark-report.json").read_text(encoding="utf-8"))
    registry = json.loads((output_dir / "model-candidate.json").read_text(encoding="utf-8"))

    assert manifest["manifest_sha256"]
    assert benchmark["dataset_manifest_sha256"] == manifest["manifest_sha256"]
    assert benchmark["artifact_sha256"]
    assert registry["model_candidate"]["artifact_sha256"] == benchmark["artifact_sha256"]
    assert registry["model_candidate"]["release_status"] == "candidate_only"
    assert registry["human_release_required"] is True
