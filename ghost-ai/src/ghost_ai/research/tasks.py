"""Research Task models and lifecycle validation for GHOST AI."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import Field, field_validator, model_validator

from ghost_ai.core.exceptions import StateTransitionError
from ghost_ai.core.models import (
    Assumption,
    FactStatement,
    GhostBaseModel,
    ResearchDomain,
    utc_now,
)
from ghost_ai.security.policy import CybersecurityAuthorization, SecurityPolicy


class TaskStatus(StrEnum):
    """Lifecycle states for a scientific research task."""

    PROPOSED = "proposed"
    ACTIVE = "active"
    UNDER_VERIFICATION = "under_verification"
    COMPLETED = "completed"
    ARCHIVED = "archived"
    BLOCKED = "blocked"


class TaskPriority(StrEnum):
    """Priority tiers for scheduling research investigations."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


_ALLOWED_TASK_TRANSITIONS: dict[TaskStatus, frozenset[TaskStatus]] = {
    TaskStatus.PROPOSED: frozenset({TaskStatus.ACTIVE, TaskStatus.BLOCKED, TaskStatus.ARCHIVED}),
    TaskStatus.ACTIVE: frozenset(
        {TaskStatus.UNDER_VERIFICATION, TaskStatus.BLOCKED, TaskStatus.ARCHIVED}
    ),
    TaskStatus.UNDER_VERIFICATION: frozenset(
        {TaskStatus.COMPLETED, TaskStatus.ACTIVE, TaskStatus.BLOCKED}
    ),
    TaskStatus.BLOCKED: frozenset({TaskStatus.ACTIVE, TaskStatus.ARCHIVED}),
    TaskStatus.COMPLETED: frozenset({TaskStatus.ARCHIVED}),
    TaskStatus.ARCHIVED: frozenset(),
}


class ResearchTask(GhostBaseModel):
    """Foundational research task separating established facts from explicit assumptions."""

    task_id: UUID = Field(default_factory=uuid4)
    title: str = Field(..., min_length=5, max_length=240)
    domain: ResearchDomain
    objective: str = Field(..., min_length=10, max_length=4000)
    status: TaskStatus = TaskStatus.PROPOSED
    priority: TaskPriority = TaskPriority.MEDIUM
    known_facts: list[FactStatement] = Field(default_factory=list)
    assumptions: list[Assumption] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    cybersecurity_authorization: CybersecurityAuthorization | None = None
    created_by: str = Field(..., min_length=2, max_length=120)
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

    @field_validator("limitations")
    @classmethod
    def _validate_limitations(cls, values: list[str]) -> list[str]:
        cleaned = [item.strip() for item in values if item.strip()]
        if len(cleaned) != len(values):
            raise ValueError("limitations must not contain empty entries.")
        return cleaned

    @model_validator(mode="after")
    def _validate_integrity_and_security(self) -> ResearchTask:
        SecurityPolicy.validate_research_intent(
            domain=self.domain,
            description=f"{self.title}\n{self.objective}",
            cybersecurity_authorization=self.cybersecurity_authorization,
        )
        if self.updated_at < self.created_at:
            raise ValueError("updated_at cannot precede created_at.")
        return self

    def transition_to(self, new_status: TaskStatus) -> None:
        """Advance task status according to the validated research lifecycle graph."""
        allowed = _ALLOWED_TASK_TRANSITIONS[self.status]
        if new_status not in allowed:
            raise StateTransitionError(
                f"Invalid task status transition: {self.status.value} -> {new_status.value}"
            )
        self.status = new_status
        self.updated_at = utc_now()
