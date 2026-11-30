"""Provider-neutral ingestion of external teacher answers."""
from __future__ import annotations
from dataclasses import asdict, dataclass
import hashlib, json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ALLOWED_STATUS = {"pending", "approved", "rejected"}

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
        if not self.candidate_id.strip() or not self.provider.strip():
            raise ValueError("candidate_id and provider are required")
        if not self.provider_model.strip() or not self.task.strip():
            raise ValueError("provider_model and task are required")
        if not self.prompt.strip() or not self.answer.strip():
            raise ValueError("prompt and answer are required")
        if self.human_status not in ALLOWED_STATUS:
            raise ValueError(f"Unsupported human_status: {self.human_status}")

    @property
    def content_sha256(self) -> str:
        canonical = json.dumps({"prompt": self.prompt, "answer": self.answer},
                               sort_keys=True, separators=(",", ":")).encode()
        return hashlib.sha256(canonical).hexdigest()

    def to_dict(self) -> dict[str, Any]:
        value = asdict(self)
        value["citations"] = list(self.citations)
        value["content_sha256"] = self.content_sha256
        return value

    @classmethod
    def from_dict(cls, value: dict[str, Any]) -> "TeacherCandidate":
        required = {"candidate_id","provider","provider_model","task","prompt","answer",
                    "captured_at","source_uri","citations","consent_granted",
                    "rights_cleared","provenance_verified"}
        missing = required.difference(value)
        if missing:
            raise ValueError(f"Teacher candidate missing fields: {', '.join(sorted(missing))}")
        citations = value["citations"]
        if not isinstance(citations, list) or not all(isinstance(x, str) for x in citations):
            raise ValueError("citations must be a list of strings")
        return cls(candidate_id=str(value["candidate_id"]), provider=str(value["provider"]),
            provider_model=str(value["provider_model"]), task=str(value["task"]),
            prompt=str(value["prompt"]), answer=str(value["answer"]),
            captured_at=str(value["captured_at"]),
            source_uri=None if value["source_uri"] is None else str(value["source_uri"]),
            citations=tuple(citations), consent_granted=bool(value["consent_granted"]),
            rights_cleared=bool(value["rights_cleared"]),
            provenance_verified=bool(value["provenance_verified"]),
            human_status=str(value.get("human_status", "pending")))

def append_candidate(path: str | Path, candidate: TeacherCandidate) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(candidate.to_dict(), sort_keys=True) + "\n")

def new_candidate(**kwargs: Any) -> TeacherCandidate:
    return TeacherCandidate(captured_at=datetime.now(timezone.utc).isoformat(),
        human_status="pending", citations=kwargs.pop("citations", ()), **kwargs)
