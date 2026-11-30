"""Provider-neutral ingestion of external teacher answers."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from typing import Any


ALLOWED_STATUS = {"pending", "approved", "rejected"}
REQUIRED_BOOLEAN_FIELDS = ("consent_granted", "rights_cleared", "provenance_verified")


@dataclass(frozen=True)
class TeacherCandidate:
    candidate_id: str
    provider: str
    provider_model: str
    task: str
    prompt: str
    answer: str
    captured_at: str
    source_uri: str | None
    citations: tuple[str, ...]
    consent_granted: bool
    rights_cleared: bool
    provenance_verified: bool
    human_status: str = "pending"

    def __post_init__(self) -> None:
        for field_name in ("candidate_id", "provider", "provider_model", "task", "prompt", "answer", "captured_at"):
            value = getattr(self, field_name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{field_name} must be a non-empty string")
        if self.source_uri is not None and not isinstance(self.source_uri, str):
            raise ValueError("source_uri must be a string or null")
        if not isinstance(self.citations, tuple) or not all(isinstance(item, str) for item in self.citations):
            raise ValueError("citations must be a tuple of strings")
        for field_name in REQUIRED_BOOLEAN_FIELDS:
            if type(getattr(self, field_name)) is not bool:
                raise ValueError(f"{field_name} must be a boolean")
        if self.human_status not in ALLOWED_STATUS:
            raise ValueError(f"Unsupported human_status: {self.human_status}")

    @property
    def content_sha256(self) -> str:
        canonical = json.dumps(
            {"prompt": self.prompt, "answer": self.answer},
            sort_keys=True,
            separators=(",", ":"),
        ).encode("utf-8")
        return hashlib.sha256(canonical).hexdigest()

    def to_dict(self) -> dict[str, Any]:
        value = asdict(self)
        value["citations"] = list(self.citations)
        value["content_sha256"] = self.content_sha256
        return value

    @classmethod
    def from_dict(cls, value: dict[str, Any]) -> "TeacherCandidate":
        if not isinstance(value, dict):
            raise ValueError("Teacher candidate must be a JSON object")
        required = {
            "candidate_id", "provider", "provider_model", "task", "prompt", "answer",
            "captured_at", "source_uri", "citations", *REQUIRED_BOOLEAN_FIELDS,
        }
        missing = required.difference(value)
        if missing:
            raise ValueError(f"Teacher candidate missing fields: {', '.join(sorted(missing))}")
        citations = value["citations"]
        if not isinstance(citations, list) or not all(isinstance(item, str) for item in citations):
            raise ValueError("citations must be a list of strings")
        for field_name in REQUIRED_BOOLEAN_FIELDS:
            if type(value[field_name]) is not bool:
                raise ValueError(f"{field_name} must be a boolean")
        return cls(
            candidate_id=value["candidate_id"],
            provider=value["provider"],
            provider_model=value["provider_model"],
            task=value["task"],
            prompt=value["prompt"],
            answer=value["answer"],
            captured_at=value["captured_at"],
            source_uri=value["source_uri"],
            citations=tuple(citations),
            consent_granted=value["consent_granted"],
            rights_cleared=value["rights_cleared"],
            provenance_verified=value["provenance_verified"],
            human_status=value.get("human_status", "pending"),
        )


def load_candidates(path: str | Path) -> list[TeacherCandidate]:
    candidates: list[TeacherCandidate] = []
    with Path(path).open("r", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, start=1):
            if not line.strip():
                continue
            try:
                value = json.loads(line)
                candidates.append(TeacherCandidate.from_dict(value))
            except (json.JSONDecodeError, TypeError, ValueError) as exc:
                raise ValueError(f"Invalid teacher candidate at line {line_number}: {exc}") from exc
    identifiers = [candidate.candidate_id for candidate in candidates]
    if len(identifiers) != len(set(identifiers)):
        raise ValueError("Duplicate teacher candidate_id detected")
    return candidates


def append_candidate(path: str | Path, candidate: TeacherCandidate) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(candidate.to_dict(), sort_keys=True) + "\n")


def new_candidate(**kwargs: Any) -> TeacherCandidate:
    kwargs.setdefault("source_uri", None)
    return TeacherCandidate(
        captured_at=datetime.now(timezone.utc).isoformat(),
        human_status="pending",
        citations=tuple(kwargs.pop("citations", ())),
        **kwargs,
    )
