"""Shared foundational data models, enums, and value objects for GHOST AI."""

from __future__ import annotations

import math
from datetime import UTC, datetime
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def utc_now() -> datetime:
    """Return the current timezone-aware UTC timestamp."""
    return datetime.now(tz=UTC)


class GhostBaseModel(BaseModel):
    """Strict base Pydantic model enforcing immutability of schema and clean strings."""

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        validate_assignment=True,
        use_enum_values=False,
    )


class ResearchDomain(StrEnum):
    """Core scientific and engineering research domains supported by GHOST AI."""

    MATHEMATICS_THEORETICAL = "mathematics_theoretical"
    PHYSICS_QUANTUM = "physics_quantum"
    CHEMISTRY_BIOLOGY = "chemistry_biology"
    AI_ML = "ai_ml"
    COMPUTER_SCIENCE_ALGORITHMS = "computer_science_algorithms"
    ROBOTICS_ENGINEERING = "robotics_engineering"
    CYBERSECURITY_DEFENSE = "cybersecurity_defense"


class FactStatement(GhostBaseModel):
    """An established factual statement backed by an explicit verifiable source."""

    fact_id: UUID = Field(default_factory=uuid4)
    statement: str = Field(..., min_length=5, max_length=2000)
    source_reference: str = Field(..., min_length=3, max_length=500)
    verified_at: datetime = Field(default_factory=utc_now)


class Assumption(GhostBaseModel):
    """An explicit unverified premise or boundary condition separated from facts."""

    assumption_id: UUID = Field(default_factory=uuid4)
    statement: str = Field(..., min_length=5, max_length=2000)
    rationale: str = Field(..., min_length=5, max_length=2000)
    impact_if_violated: str = Field(..., min_length=5, max_length=2000)


class UncertaintyAssessment(GhostBaseModel):
    """Quantified and qualitative uncertainty plus explicit limitations."""

    confidence_score: float = Field(..., ge=0.0, le=1.0)
    confidence_interval: tuple[float, float] | None = None
    uncertainty_notes: str = Field(..., min_length=5, max_length=2000)
    limitations: list[str] = Field(default_factory=list)

    @field_validator("confidence_score")
    @classmethod
    def _validate_finite_confidence(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("confidence_score must be finite.")
        return value

    @field_validator("limitations")
    @classmethod
    def _validate_limitations_entries(cls, values: list[str]) -> list[str]:
        cleaned = [item.strip() for item in values if item.strip()]
        if len(cleaned) != len(values):
            raise ValueError("limitations must not contain empty entries.")
        return cleaned

    @model_validator(mode="after")
    def _validate_interval(self) -> UncertaintyAssessment:
        if self.confidence_interval is not None:
            low, high = self.confidence_interval
            if not (math.isfinite(low) and math.isfinite(high)):
                raise ValueError("confidence_interval bounds must be finite.")
            if low > high:
                raise ValueError("confidence_interval lower bound cannot exceed upper bound.")
        return self
