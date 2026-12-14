"""Versioned manifest generation for curated training records."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from ghost_ai.learning.model import DatasetRecord, load_records, curate_records


def canonical_record(record: DatasetRecord) -> dict[str, object]:
    return {
        "record_id": record.record_id,
        "text": record.text,
        "label": record.label,
        "source": record.source,
        "license_id": record.license_id,
        "consent_granted": record.consent_granted,
        "rights_cleared": record.rights_cleared,
        "verified": record.verified,
        "human_approved": record.human_approved,
        "split": record.split,
    }


def build_manifest(dataset_path: str | Path, output_path: str | Path) -> dict[str, object]:
    records = load_records(dataset_path)
    curated = {
        split: curate_records(records, split)
        for split in ("train", "validation", "test")
    }
    payload = {
        "format_version": 1,
        "dataset_id": "ghost-curated-learning",
        "records": {
            split: [canonical_record(record) for record in items]
            for split, items in curated.items()
        },
        "counts": {split: len(items) for split, items in curated.items()},
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    payload["manifest_sha256"] = hashlib.sha256(canonical).hexdigest()
    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return payload
