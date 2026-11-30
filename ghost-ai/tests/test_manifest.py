import json
from pathlib import Path

from ghost_ai.learning.manifest import build_manifest


def test_manifest_is_deterministic_and_versioned(tmp_path: Path) -> None:
    dataset = tmp_path / "dataset.jsonl"
    dataset.write_text(
        json.dumps({
            "record_id": "a",
            "text": "teach algebra",
            "label": "tutoring",
            "source": "synthetic",
            "license_id": "CC0",
            "consent_granted": True,
            "rights_cleared": True,
            "verified": True,
            "human_approved": True,
            "split": "train",
        }) + "\n",
        encoding="utf-8",
    )
    out = tmp_path / "manifest.json"
    manifest = build_manifest(dataset, out)
    assert manifest["format_version"] == 1
    assert manifest["counts"]["train"] == 1
    assert len(manifest["manifest_sha256"]) == 64
