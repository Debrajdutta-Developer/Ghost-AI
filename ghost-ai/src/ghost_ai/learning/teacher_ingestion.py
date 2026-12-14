"""Permission-aware intake and human review for external teacher answers.

This module stores teacher outputs as untrusted candidates. It does not
establish factual truth, infer licensing rights, or train a model automatically.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import datetime, timezone
import hashlib
from typing import Iterable
from urllib.parse import urlparse

from ghost_ai.learning.model import DatasetRecord


@dataclass(frozen=True)
class TeacherAnswerCandidate:
    candidate_id: str
    task_id: str
    provider: str
    model: str
    answer_text: str
    captured_at: str
    prompt_sha256: str
    terms_reference: str
    citations: tuple[str, ...] = ()
    storage_permission: bool = False
    output_rights_cleared: bool = False
    consent_granted: bool = False
    contains_personal_data: bool = False
    contains_confidential_data: bool = False
    review_status: str = "pending"
    reviewer_id: str | None = None
    reviewed_at: str | None = None
    verification_status: str = "unverified"
    review_notes: str = ""

    @classmethod
    def create(
        cls,
        *,
        candidate_id: str,
        task_id: str,
        provider: str,
        model: str,
        answer_text: str,
        prompt_text: str,
        terms_reference: str,
        citations: Iterable[str] = (),
        storage_permission: bool = False,
        output_rights_cleared: bool = False,
        consent_granted: bool = False,
        contains_personal_data: bool = False,
        contains_confidential_data: bool = False,
    ) -> "TeacherAnswerCandidate":
        values = (candidate_id, task_id, provider, model, answer_text, terms_reference)
        if any(not value.strip() for value in values):
            raise ValueError("Candidate identifiers, provenance, answer, and terms reference are required")
        if not prompt_text.strip():
            raise ValueError("A prompt is required to calculate its provenance digest")
        candidate = cls(
            candidate_id=candidate_id.strip(),
            task_id=task_id.strip(),
            provider=provider.strip(),
            model=model.strip(),
            answer_text=answer_text.strip(),
            captured_at=datetime.now(timezone.utc).isoformat(),
            prompt_sha256=hashlib.sha256(prompt_text.encode("utf-8")).hexdigest(),
            terms_reference=terms_reference.strip(),
            citations=tuple(citations),
            storage_permission=storage_permission,
            output_rights_cleared=output_rights_cleared,
            consent_granted=consent_granted,
            contains_personal_data=contains_personal_data,
            contains_confidential_data=contains_confidential_data,
        )
        validate_candidate(candidate)
        return candidate


def validate_candidate(candidate: TeacherAnswerCandidate) -> None:
    """Validate structure and safe-to-store declarations, not factual accuracy."""
    required = (
        candidate.candidate_id, candidate.task_id, candidate.provider,
        candidate.model, candidate.answer_text, candidate.terms_reference,
        candidate.prompt_sha256,
    )
    if any(not item.strip() for item in required):
        raise ValueError("Candidate is missing required provenance or content")
    if len(candidate.prompt_sha256) != 64 or any(
        char not in "0123456789abcdef" for char in candidate.prompt_sha256
    ):
        raise ValueError("prompt_sha256 must be a lowercase SHA-256 digest")
    if candidate.contains_personal_data or candidate.contains_confidential_data:
        raise ValueError("Personal or confidential data must not enter the teacher dataset")
    if candidate.review_status not in {"pending", "approved", "rejected"}:
        raise ValueError("Unsupported review status")
    if candidate.verification_status not in {"unverified", "verified", "rejected"}:
        raise ValueError("Unsupported verification status")
    for citation in candidate.citations:
        parsed = urlparse(citation)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError("Citations must be absolute HTTPS URLs")


def find_duplicate(candidate: TeacherAnswerCandidate, existing: Iterable[TeacherAnswerCandidate]) -> str | None:
    """Return an existing candidate ID when normalized answer content matches."""
    digest = hashlib.sha256(" ".join(candidate.answer_text.casefold().split()).encode("utf-8")).hexdigest()
    for item in existing:
        other = hashlib.sha256(" ".join(item.answer_text.casefold().split()).encode("utf-8")).hexdigest()
        if digest == other:
            return item.candidate_id
    return None


def reject_candidate(candidate: TeacherAnswerCandidate, *, reviewer_id: str, reason: str) -> TeacherAnswerCandidate:
    if not reviewer_id.strip() or not reason.strip():
        raise ValueError("A reviewer ID and rejection reason are required")
    return replace(
        candidate,
        review_status="rejected",
        reviewer_id=reviewer_id.strip(),
        reviewed_at=datetime.now(timezone.utc).isoformat(),
        review_notes=reason.strip(),
    )


def approve_candidate(
    candidate: TeacherAnswerCandidate,
    *,
    reviewer_id: str,
    rights_confirmed: bool,
    consent_confirmed: bool,
    evidence_checked: bool,
    verification_passed: bool,
    notes: str = "",
) -> TeacherAnswerCandidate:
    """Approve only after a human explicitly confirms each independent gate."""
    validate_candidate(candidate)
    if candidate.review_status != "pending":
        raise ValueError("Only pending candidates can be reviewed")
    if not reviewer_id.strip():
        raise ValueError("A human reviewer ID is required")
    if not (
        candidate.storage_permission
        and candidate.output_rights_cleared
        and candidate.consent_granted
        and rights_confirmed
        and consent_confirmed
        and evidence_checked
        and verification_passed
    ):
        raise ValueError("All storage, rights, consent, evidence, and verification gates must pass")
    if not candidate.citations:
        raise ValueError("At least one HTTPS citation is required before approval")
    return replace(
        candidate,
        review_status="approved",
        reviewer_id=reviewer_id.strip(),
        reviewed_at=datetime.now(timezone.utc).isoformat(),
        verification_status="verified",
        review_notes=notes.strip(),
    )


def export_approved_record(
    candidate: TeacherAnswerCandidate,
    *,
    label: str,
    split: str,
) -> DatasetRecord:
    """Convert a fully approved candidate into the existing training-record schema."""
    validate_candidate(candidate)
    if candidate.review_status != "approved" or candidate.verification_status != "verified":
        raise ValueError("Only human-approved and verified candidates can be exported")
    if not candidate.storage_permission or not candidate.output_rights_cleared or not candidate.consent_granted:
        raise ValueError("Candidate lacks explicit storage, output-rights, or consent clearance")
    if not label.strip():
        raise ValueError("A task label is required")
    return DatasetRecord.from_dict({
        "record_id": candidate.candidate_id,
        "text": candidate.answer_text,
        "label": label.strip(),
        "source": f"teacher:{candidate.provider}/{candidate.model}",
        "license_id": candidate.terms_reference,
        "consent_granted": True,
        "rights_cleared": True,
        "verified": True,
        "human_approved": True,
        "split": split,
    })
