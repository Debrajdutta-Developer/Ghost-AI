"""Tests for permission-aware teacher answer intake."""
from __future__ import annotations

import pytest

from ghost_ai.learning.teacher_ingestion import (
    TeacherAnswerCandidate,
    approve_candidate,
    export_approved_record,
    find_duplicate,
    reject_candidate,
    validate_candidate,
)


def candidate(**overrides: object) -> TeacherAnswerCandidate:
    values: dict[str, object] = {
        "candidate_id": "cand-001",
        "task_id": "task-001",
        "provider": "example-provider",
        "model": "example-teacher",
        "answer_text": "A candidate explanation with a traceable source.",
        "prompt_text": "Explain the sample research question.",
        "terms_reference": "provider-output-terms-reviewed",
        "citations": ["https://example.org/research"],
        "storage_permission": True,
        "output_rights_cleared": True,
        "consent_granted": True,
    }
    values.update(overrides)
    return TeacherAnswerCandidate.create(**values)  # type: ignore[arg-type]


def test_candidate_starts_pending_and_records_prompt_digest() -> None:
    item = candidate()
    assert item.review_status == "pending"
    assert item.verification_status == "unverified"
    assert len(item.prompt_sha256) == 64
    assert item.reviewer_id is None


def test_personal_or_confidential_data_is_rejected() -> None:
    with pytest.raises(ValueError, match="must not enter"):
        candidate(contains_personal_data=True)
    with pytest.raises(ValueError, match="must not enter"):
        candidate(contains_confidential_data=True)


def test_non_https_citation_is_rejected() -> None:
    with pytest.raises(ValueError, match="HTTPS"):
        candidate(citations=["http://example.org/source"])


def test_duplicate_answer_detection_is_deterministic() -> None:
    original = candidate()
    duplicate = candidate(candidate_id="cand-002", answer_text="  A CANDIDATE explanation with a traceable source. ")
    assert find_duplicate(duplicate, [original]) == "cand-001"


def test_approval_requires_every_independent_gate() -> None:
    with pytest.raises(ValueError, match="gates must pass"):
        approve_candidate(
            candidate(),
            reviewer_id="human-reviewer",
            rights_confirmed=True,
            consent_confirmed=True,
            evidence_checked=True,
            verification_passed=False,
        )


def test_approved_candidate_can_be_exported_but_not_before() -> None:
    pending = candidate()
    with pytest.raises(ValueError, match="Only human-approved"):
        export_approved_record(pending, label="research", split="train")

    approved = approve_candidate(
        pending,
        reviewer_id="human-reviewer",
        rights_confirmed=True,
        consent_confirmed=True,
        evidence_checked=True,
        verification_passed=True,
        notes="Source checked and output use explicitly cleared.",
    )
    record = export_approved_record(approved, label="research", split="train")
    assert record.record_id == "cand-001"
    assert record.human_approved is True
    assert record.verified is True


def test_rejected_candidate_cannot_be_exported() -> None:
    rejected = reject_candidate(candidate(), reviewer_id="human-reviewer", reason="Unsupported claims")
    with pytest.raises(ValueError, match="Only human-approved"):
        export_approved_record(rejected, label="research", split="train")


def test_candidate_validator_does_not_claim_factual_truth() -> None:
    item = candidate()
    validate_candidate(item)
    assert item.verification_status == "unverified"
