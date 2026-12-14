"""Hypothesis models and scientific integrity invariants for GHOST AI."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import Field, model_validator

from ghost_ai.core.exceptions import ScientificIntegrityError, StateTransitionError
from ghost_ai.core.models import (
    Assumption,
    GhostBaseModel,
    UncertaintyAssessment,
    utc_now,
)
from ghost_ai.security.policy import SecurityPolicy


class HypothesisStatus(StrEnum):
    """Lifecycle states for a scientific hypothesis."""

    DRAFT = "draft"
    PROPOSED = "proposed"
    UNDER_TEST = "under_test"
    CORROBORATED = "corroborated"
    REFUTED = "refuted"
    INCONCLUSIVE = "inconclusive"
    RETRACTED = "retracted"


_ALLOWED_HYPOTHESIS_TRANSITIONS: dict[HypothesisStatus, frozenset[HypothesisStatus]] = {
    HypothesisStatus.DRAFT: frozenset({HypothesisStatus.PROPOSED, HypothesisStatus.RETRACTED}),
    HypothesisStatus.PROPOSED: frozenset(
        {HypothesisStatus.UNDER_TEST, HypothesisStatus.RETRACTED}
    ),
    HypothesisStatus.UNDER_TEST: frozenset(
        {
            HypothesisStatus.CORROBORATED,
            HypothesisStatus.REFUTED,
            HypothesisStatus.INCONCLUSIVE,
            HypothesisStatus.RETRACTED,
        }
    ),
    HypothesisStatus.INCONCLUSIVE: frozenset(
        {HypothesisStatus.UNDER_TEST, HypothesisStatus.RETRACTED}
    ),
    HypothesisStatus.CORROBORATED: frozenset({HypothesisStatus.RETRACTED}),
    HypothesisStatus.REFUTED: frozenset({HypothesisStatus.RETRACTED}),
    HypothesisStatus.RETRACTED: frozenset(),
}


class Hypothesis(GhostBaseModel):
    """Falsifiable scientific hypothesis strictly separated from verified discoveries."""

    hypothesis_id: UUID = Field(default_factory=uuid4)
    task_id: UUID
    statement: str = Field(..., min_length=10, max_length=3000)
    rationale: str = Field(..., min_length=10, max_length=3000)
    falsification_criteria: str = Field(..., min_length=10, max_length=2000)
    assumptions: list[Assumption] = Field(default_factory=list)
    supporting_fact_ids: list[UUID] = Field(default_factory=list)
    uncertainty: UncertaintyAssessment
    status: HypothesisStatus = HypothesisStatus.DRAFT
    verification_id: UUID | None = None
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

    @model_validator(mode="after")
    def _validate_scientific_integrity(self) -> Hypothesis:
        SecurityPolicy.validate_no_hardcoded_secrets(self.statement, field_name="statement")
        SecurityPolicy.validate_no_hardcoded_secrets(self.rationale, field_name="rationale")

        if self.updated_at < self.created_at:
            raise ValueError("updated_at cannot precede created_at.")

        if self.status == HypothesisStatus.CORROBORATED and self.verification_id is None:
            raise ScientificIntegrityError(
                "A hypothesis cannot be marked CORROBORATED without a linked verification_id."
            )

        if self.status in {
            HypothesisStatus.CORROBORATED,
            HypothesisStatus.REFUTED,
            HypothesisStatus.INCONCLUSIVE,
        } and not self.uncertainty.limitations:
            raise ScientificIntegrityError(
                "Evaluated hypotheses must document at least one limitation in uncertainty."
            )

        return self

    def is_discovery_eligible(self) -> bool:
        """Return True only when corroborated with an explicit verification link."""
        return self.status == HypothesisStatus.CORROBORATED and self.verification_id is not None

    def transition_to(
        self,
        new_status: HypothesisStatus,
        *,
        verification_id: UUID | None = None,
    ) -> None:
        """Advance hypothesis status while enforcing verification and transition rules."""
        allowed = _ALLOWED_HYPOTHESIS_TRANSITIONS[self.status]
        if new_status not in allowed:
            raise StateTransitionError(
                f"Invalid hypothesis status transition: {self.status.value} -> {new_status.value}"
            )
        if new_status == HypothesisStatus.CORROBORATED:
            effective_verification = verification_id or self.verification_id
            if effective_verification is None:
                raise ScientificIntegrityError(
                    "Cannot transition hypothesis to CORROBORATED without verification_id."
                )
            self.verification_id = effective_verification
        self.status = new_status
        self.updated_at = utc_now()
