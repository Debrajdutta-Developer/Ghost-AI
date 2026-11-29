"""Evidence records and source provenance models for GHOST AI."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import Field, field_validator, model_validator

from ghost_ai.core.exceptions import ScientificIntegrityError
from ghost_ai.core.models import GhostBaseModel, UncertaintyAssessment, utc_now
from ghost_ai.security.policy import SecurityPolicy


class EvidenceType(StrEnum):
    """Categories of scientific, mathematical, or engineering evidence."""

    EMPIRICAL_MEASUREMENT = "empirical_measurement"
    MATHEMATICAL_PROOF = "mathematical_proof"
    SIMULATION_OUTPUT = "simulation_output"
    PEER_REVIEWED_LITERATURE = "peer_reviewed_literature"
    DATASET_OBSERVATION = "dataset_observation"
    AUTHORIZED_SECURITY_AUDIT = "authorized_security_audit"
    NEGATIVE_RESULT = "negative_result"


class SourceReliability(StrEnum):
    """Assessment of source provenance quality."""

    HIGH = "high"
    MODERATE = "moderate"
    LOW = "low"
    UNVERIFIED = "unverified"


class EvidenceSource(GhostBaseModel):
    """Mandatory provenance record identifying the origin of an EvidenceRecord."""

    source_id: str = Field(..., min_length=3, max_length=500)
    title: str = Field(..., min_length=3, max_length=300)
    author_or_instrument: str = Field(..., min_length=2, max_length=200)
    published_or_recorded_at: datetime
    reliability: SourceReliability
    checksum_sha256: str | None = Field(default=None, pattern=r"^[a-fA-F0-9]{64}$")

    @model_validator(mode="after")
    def _validate_source_hygiene(self) -> EvidenceSource:
        SecurityPolicy.validate_no_hardcoded_secrets(self.source_id, field_name="source_id")
        return self


class EvidenceRecord(GhostBaseModel):
    """Traceable piece of scientific evidence with explicit provenance and limitations."""

    evidence_id: UUID = Field(default_factory=uuid4)
    task_id: UUID
    hypothesis_id: UUID | None = None
    evidence_type: EvidenceType
    summary: str = Field(..., min_length=10, max_length=3000)
    supports_hypothesis: bool | None = None
    source: EvidenceSource
    uncertainty: UncertaintyAssessment
    limitations: list[str] = Field(..., min_length=1)
    recorded_at: datetime = Field(default_factory=utc_now)

    @field_validator("limitations")
    @classmethod
    def _validate_limitations(cls, values: list[str]) -> list[str]:
        cleaned = [item.strip() for item in values if item.strip()]
        if len(cleaned) != len(values):
            raise ValueError("limitations must not contain empty entries.")
        return cleaned

    @model_validator(mode="after")
    def _validate_evidence_integrity(self) -> EvidenceRecord:
        SecurityPolicy.validate_no_hardcoded_secrets(self.summary, field_name="summary")
        if self.evidence_type == EvidenceType.NEGATIVE_RESULT and self.supports_hypothesis is True:
            raise ScientificIntegrityError(
                "A NEGATIVE_RESULT evidence record cannot have supports_hypothesis=True."
            )
        return self
