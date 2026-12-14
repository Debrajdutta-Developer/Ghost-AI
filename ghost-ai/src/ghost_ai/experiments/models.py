"""Experiment records, reproducibility specifications, and failure tracking."""

from __future__ import annotations

import math
from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import Field, field_validator, model_validator

from ghost_ai.core.exceptions import ScientificIntegrityError
from ghost_ai.core.models import GhostBaseModel
from ghost_ai.security.policy import SandboxPolicy, SecurityPolicy


class ExperimentStatus(StrEnum):
    """Execution states for a scientific or engineering experiment."""

    PLANNED = "planned"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    ABORTED = "aborted"
    INVALIDATED = "invalidated"


class ExperimentParameter(GhostBaseModel):
    """Typed parameter recorded for experimental reproducibility."""

    name: str = Field(..., min_length=1, max_length=120)
    value: str | int | float | bool
    unit: str | None = Field(default=None, max_length=60)


class ReproducibilitySpec(GhostBaseModel):
    """Execution metadata required to reproduce an experiment independently."""

    deterministic: bool = True
    random_seed: int | None = Field(default=None, ge=0)
    environment_spec: str = Field(..., min_length=3, max_length=500)
    code_revision: str = Field(..., min_length=3, max_length=128)


class ExperimentRecord(GhostBaseModel):
    """Complete record of a planned, succeeded, or failed experiment."""

    experiment_id: UUID = Field(default_factory=uuid4)
    task_id: UUID
    hypothesis_id: UUID
    title: str = Field(..., min_length=5, max_length=240)
    protocol: str = Field(..., min_length=10, max_length=4000)
    status: ExperimentStatus = ExperimentStatus.PLANNED
    parameters: list[ExperimentParameter] = Field(default_factory=list)
    reproducibility: ReproducibilitySpec
    sandbox_policy: SandboxPolicy
    metrics: dict[str, float] = Field(default_factory=dict)
    failure_reason: str | None = Field(default=None, min_length=5, max_length=2000)
    limitations: list[str] = Field(default_factory=list)
    evidence_ids: list[UUID] = Field(default_factory=list)
    started_at: datetime | None = None
    completed_at: datetime | None = None

    @field_validator("metrics")
    @classmethod
    def _validate_finite_metrics(cls, values: dict[str, float]) -> dict[str, float]:
        for key, value in values.items():
            if not math.isfinite(value):
                raise ValueError(f"Metric '{key}' must be a finite number.")
        return values

    @field_validator("limitations")
    @classmethod
    def _validate_limitations(cls, values: list[str]) -> list[str]:
        cleaned = [item.strip() for item in values if item.strip()]
        if len(cleaned) != len(values):
            raise ValueError("limitations must not contain empty entries.")
        return cleaned

    @model_validator(mode="after")
    def _validate_experiment_integrity(self) -> ExperimentRecord:
        SecurityPolicy.validate_no_hardcoded_secrets(self.protocol, field_name="protocol")

        if self.started_at is not None and self.completed_at is not None:
            if self.completed_at < self.started_at:
                raise ValueError("completed_at cannot precede started_at.")

        if self.status in {
            ExperimentStatus.FAILED,
            ExperimentStatus.ABORTED,
            ExperimentStatus.INVALIDATED,
        } and not self.failure_reason:
            raise ScientificIntegrityError(
                f"Experiment with status '{self.status.value}' must specify a failure_reason."
            )

        if self.status == ExperimentStatus.SUCCEEDED and self.failure_reason is not None:
            raise ScientificIntegrityError(
                "A SUCCEEDED experiment must not include a failure_reason."
            )

        if self.status in {
            ExperimentStatus.SUCCEEDED,
            ExperimentStatus.FAILED,
            ExperimentStatus.ABORTED,
        } and not self.limitations:
            raise ScientificIntegrityError(
                "Completed or failed experiments must document at least one limitation."
            )

        return self
