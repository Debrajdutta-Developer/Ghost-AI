"""Append-only research history and audit trail models."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID, uuid4

from pydantic import ConfigDict, Field

from ghost_ai.core.models import GhostBaseModel, utc_now


class HistoryEventType(StrEnum):
    """Canonical lifecycle events recorded in GHOST AI research history."""

    TASK_CREATED = "task_created"
    TASK_UPDATED = "task_updated"
    HYPOTHESIS_CREATED = "hypothesis_created"
    HYPOTHESIS_STATUS_CHANGED = "hypothesis_status_changed"
    EVIDENCE_RECORDED = "evidence_recorded"
    EXPERIMENT_RECORDED = "experiment_recorded"
    EXPERIMENT_FAILED = "experiment_failed"
    VERIFICATION_COMPLETED = "verification_completed"
    DISCOVERY_ACCEPTED = "discovery_accepted"
    SECURITY_APPROVAL_GRANTED = "security_approval_granted"
    SECURITY_POLICY_VIOLATION = "security_policy_violation"


class ResearchHistoryEntry(GhostBaseModel):
    """Immutable audit entry documenting an action in a research lifecycle."""

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        frozen=True,
    )

    entry_id: UUID = Field(default_factory=uuid4)
    timestamp: datetime = Field(default_factory=utc_now)
    task_id: UUID | None = None
    entity_id: UUID | None = None
    event_type: HistoryEventType
    actor: str = Field(..., min_length=2, max_length=120)
    summary: str = Field(..., min_length=5, max_length=1000)
    details: dict[str, Any] = Field(default_factory=dict)


class ResearchHistoryLog:
    """In-memory append-only research audit ledger."""

    def __init__(self) -> None:
        self._entries: list[ResearchHistoryEntry] = []

    def record(
        self,
        *,
        event_type: HistoryEventType,
        actor: str,
        summary: str,
        task_id: UUID | None = None,
        entity_id: UUID | None = None,
        details: dict[str, Any] | None = None,
    ) -> ResearchHistoryEntry:
        """Validate and append an immutable history entry."""
        entry = ResearchHistoryEntry(
            event_type=event_type,
            actor=actor,
            summary=summary,
            task_id=task_id,
            entity_id=entity_id,
            details=dict(details or {}),
        )
        self._entries.append(entry)
        return entry

    def list_entries(
        self,
        *,
        task_id: UUID | None = None,
        event_type: HistoryEventType | None = None,
    ) -> tuple[ResearchHistoryEntry, ...]:
        """Return an immutable snapshot of matching history entries in chronological order."""
        items = self._entries
        if task_id is not None:
            items = [entry for entry in items if entry.task_id == task_id]
        if event_type is not None:
            items = [entry for entry in items if entry.event_type == event_type]
        return tuple(items)

    def __len__(self) -> int:
        return len(self._entries)
