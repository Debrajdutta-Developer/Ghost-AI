"""Verification results, checks, and discovery claim models for GHOST AI."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import Field, field_validator, model_validator

from ghost_ai.core.exceptions import ScientificIntegrityError
from ghost_ai.core.models import GhostBaseModel, UncertaintyAssessment, utc_now
from ghost_ai.security.policy import HumanApprovalRecord


class VerificationStatus(StrEnum):
    """Possible outcomes of scientific verification."""

    PENDING = "pending"
    VERIFIED = "verified"
    REJECTED = "rejected"
    NEEDS_REPLICATION = "needs_replication"
    INCONCLUSIVE = "inconclusive"


class VerificationCheck(GhostBaseModel):
    """Individual deterministic check executed during verification."""

    check_name: str = Field(..., min_length=3, max_length=120)
    passed: bool
    details: str = Field(..., min_length=5, max_length=1000)


class VerificationResult(GhostBaseModel):
    """Formal verification assessment of a hypothesis against evidence and experiments."""

    verification_id: UUID = Field(default_factory=uuid4)
    task_id: UUID
    hypothesis_id: UUID
    status: VerificationStatus
    reproducible: bool
    replication_count: int = Field(default=0, ge=0)
    checks: list[VerificationCheck] = Field(..., min_length=1)
    uncertainty: UncertaintyAssessment
    limitations: list[str] = Field(..., min_length=1)
    verified_by: str = Field(..., min_length=2, max_length=120)
    verified_at: datetime = Field(default_factory=utc_now)

    @field_validator("limitations")
    @classmethod
    def _validate_limitations(cls, values: list[str]) -> list[str]:
        cleaned = [item.strip() for item in values if item.strip()]
        if len(cleaned) != len(values):
            raise ValueError("limitations must not contain empty entries.")
        return cleaned

    @model_validator(mode="after")
    def _validate_verification_invariants(self) -> VerificationResult:
        if self.status == VerificationStatus.VERIFIED:
            if not self.reproducible:
                raise ScientificIntegrityError(
                    "A VERIFIED result must confirm reproducibility (reproducible=True)."
                )
            if self.replication_count < 1:
                raise ScientificIntegrityError(
                    "A VERIFIED result requires at least one reproducible replication."
                )
            if any(not check.passed for check in self.checks):
                raise ScientificIntegrityError(
                    "A VERIFIED result cannot have failed verification checks."
                )
        return self


class DiscoveryClaim(GhostBaseModel):
    """Accepted scientific discovery backed by reproducible verification and limitations."""

    discovery_id: UUID = Field(default_factory=uuid4)
    task_id: UUID
    hypothesis_id: UUID
    verification_id: UUID
    title: str = Field(..., min_length=5, max_length=240)
    statement: str = Field(..., min_length=10, max_length=3000)
    supporting_evidence_ids: list[UUID] = Field(..., min_length=1)
    replicated_experiment_ids: list[UUID] = Field(..., min_length=1)
    uncertainty: UncertaintyAssessment
    limitations: list[str] = Field(..., min_length=1)
    human_approval: HumanApprovalRecord | None = None
    accepted_at: datetime = Field(default_factory=utc_now)

    @field_validator("limitations")
    @classmethod
    def _validate_limitations(cls, values: list[str]) -> list[str]:
        cleaned = [item.strip() for item in values if item.strip()]
        if len(cleaned) != len(values):
            raise ValueError("limitations must not contain empty entries.")
        return cleaned
