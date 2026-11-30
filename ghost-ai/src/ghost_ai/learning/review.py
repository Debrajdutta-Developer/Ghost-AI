"""Deterministic review, duplicate detection, and disagreement tracking."""
from __future__ import annotations
from dataclasses import dataclass
import hashlib, json
from pathlib import Path
from typing import Iterable
from ghost_ai.learning.teacher import TeacherCandidate

@dataclass(frozen=True)
class ReviewDecision:
    candidate_id: str
    status: str
    reason: str

def normalized_content_hash(candidate: TeacherCandidate) -> str:
    return hashlib.sha256(" ".join(candidate.answer.lower().split()).encode()).hexdigest()

def find_duplicates(candidates: Iterable[TeacherCandidate]) -> dict[str, list[str]]:
    groups: dict[str, list[str]] = {}
    for candidate in candidates:
        groups.setdefault(normalized_content_hash(candidate), []).append(candidate.candidate_id)
    return {key: ids for key, ids in groups.items() if len(ids) > 1}

def detect_disagreement(candidates: Iterable[TeacherCandidate]) -> list[dict[str, object]]:
    by_task: dict[str, list[TeacherCandidate]] = {}
    for candidate in candidates:
        by_task.setdefault(candidate.task, []).append(candidate)
    disagreements = []
    for task, items in sorted(by_task.items()):
        hashes = {normalized_content_hash(item) for item in items}
        if len(hashes) > 1 and len(items) > 1:
            disagreements.append({"task": task, "candidate_ids": [i.candidate_id for i in items],
                "distinct_answer_hashes": len(hashes), "requires_human_review": True})
    return disagreements

def review_candidate(candidate: TeacherCandidate) -> ReviewDecision:
    if not candidate.consent_granted:
        return ReviewDecision(candidate.candidate_id, "rejected", "consent_not_granted")
    if not candidate.rights_cleared:
        return ReviewDecision(candidate.candidate_id, "rejected", "rights_not_cleared")
    if not candidate.provenance_verified:
        return ReviewDecision(candidate.candidate_id, "rejected", "provenance_not_verified")
    if candidate.human_status == "approved":
        return ReviewDecision(candidate.candidate_id, "approved", "human_approved")
    if candidate.human_status == "rejected":
        return ReviewDecision(candidate.candidate_id, "rejected", "human_rejected")
    return ReviewDecision(candidate.candidate_id, "pending", "awaiting_human_approval")

def export_review_queue(candidates: Iterable[TeacherCandidate], output_path: str | Path) -> dict[str, object]:
    items = list(candidates)
    payload = {"format_version": 1, "candidates": [i.to_dict() for i in items],
        "decisions": [review_candidate(i).__dict__ for i in items],
        "duplicates": find_duplicates(items), "disagreements": detect_disagreement(items)}
    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return payload
