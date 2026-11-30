"""Rights-gated export from reviewed teacher candidates to training JSONL."""
from __future__ import annotations
import json
from pathlib import Path
from typing import Iterable
from ghost_ai.learning.model import DatasetRecord
from ghost_ai.learning.teacher import TeacherCandidate

def export_approved_records(candidates: Iterable[TeacherCandidate], *, output_path: str | Path,
                            label: str, split: str = "train") -> int:
    if split not in {"train", "validation", "test"}:
        raise ValueError("Unsupported split")
    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with destination.open("w", encoding="utf-8") as handle:
        for candidate in candidates:
            if not (candidate.consent_granted and candidate.rights_cleared and
                    candidate.provenance_verified and candidate.human_status == "approved"):
                continue
            record = DatasetRecord(record_id=f"teacher-{candidate.candidate_id}",
                text=candidate.answer, label=label,
                source=f"teacher:{candidate.provider}:{candidate.provider_model}",
                license_id="reviewed-teacher-source", consent_granted=True,
                rights_cleared=True, verified=True, human_approved=True, split=split)
            handle.write(json.dumps(record.__dict__, sort_keys=True) + "\n")
            count += 1
    return count
