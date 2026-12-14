"""Tests for valid EvidenceRecord and EvidenceSource provenance models."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from ghost_ai.core import UncertaintyAssessment
from ghost_ai.evidence import EvidenceRecord, EvidenceSource, EvidenceType, SourceReliability


def test_valid_supporting_evidence_record_with_provenance() -> None:
    source = EvidenceSource(
        source_id="doi:10.1000/ghost-ai-bench-001",
        title="Cryogenic Transmon Coherence Dataset v2",
        author_or_instrument="Dilution Refrigerator Telemetry Rig B",
        published_or_recorded_at=datetime(2026, 10, 12, 14, 30, tzinfo=UTC),
        reliability=SourceReliability.HIGH,
        checksum_sha256="a" * 64,
    )

    record = EvidenceRecord(
        task_id=uuid4(),
        hypothesis_id=uuid4(),
        evidence_type=EvidenceType.EMPIRICAL_MEASUREMENT,
        summary="Measured T2 coherence extension from 84us to 112us across 50 calibration cycles.",
        supports_hypothesis=True,
        source=source,
        uncertainty=UncertaintyAssessment(
            confidence_score=0.88,
            confidence_interval=(108.5, 115.2),
            uncertainty_notes="Standard error across 50 independent thermal cycles.",
            limitations=["Measured at 12 mK baseline; thermal drift above 15 mK untested."],
        ),
        limitations=["Single cryostat geometry tested."],
    )

    assert record.supports_hypothesis is True
    assert record.source.reliability == SourceReliability.HIGH
    assert record.source.checksum_sha256 == "a" * 64


def test_valid_negative_result_evidence_record() -> None:
    source = EvidenceSource(
        source_id="lab://runs/exp-neg-404",
        title="Failed Catalyst Yield Screening Run",
        author_or_instrument="Automated Flow Reactor #3",
        published_or_recorded_at=datetime(2026, 11, 1, 9, 0, tzinfo=UTC),
        reliability=SourceReliability.HIGH,
    )

    record = EvidenceRecord(
        task_id=uuid4(),
        hypothesis_id=uuid4(),
        evidence_type=EvidenceType.NEGATIVE_RESULT,
        summary="Reaction yield remained below 3% under all tested pH levels (4.0 to 9.0).",
        supports_hypothesis=False,
        source=source,
        uncertainty=UncertaintyAssessment(
            confidence_score=0.91,
            uncertainty_notes="HPLC calibration error +/- 0.4%.",
            limitations=["Tested only in aqueous buffer without co-solvents."],
        ),
        limitations=["Does not rule out non-aqueous solvent pathways."],
    )

    assert record.evidence_type == EvidenceType.NEGATIVE_RESULT
    assert record.supports_hypothesis is False
