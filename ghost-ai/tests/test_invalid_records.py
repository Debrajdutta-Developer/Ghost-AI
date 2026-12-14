"""Tests for invalid, incomplete, unverified, or policy-violating records."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from pydantic import ValidationError

from ghost_ai.core import (
    ConfigurationError,
    ResearchDomain,
    ScientificIntegrityError,
    SecurityPolicyError,
    StateTransitionError,
    UncertaintyAssessment,
    load_config,
)
from ghost_ai.evidence import EvidenceRecord, EvidenceSource, EvidenceType, SourceReliability
from ghost_ai.experiments import ExperimentRecord, ExperimentStatus, ReproducibilitySpec
from ghost_ai.research import Hypothesis, HypothesisStatus, ResearchTask, TaskStatus
from ghost_ai.security import HumanApprovalRecord, OperationClassification, SandboxPolicy
from ghost_ai.verification import (
    VerificationCheck,
    VerificationEngine,
    VerificationResult,
    VerificationStatus,
)


def _valid_uncertainty() -> UncertaintyAssessment:
    return UncertaintyAssessment(
        confidence_score=0.75,
        uncertainty_notes="Preliminary uncertainty range.",
        limitations=["Bounded test regime."],
    )


def test_rejects_extra_fields_and_empty_limitations() -> None:
    with pytest.raises(ValidationError):
        UncertaintyAssessment(
            confidence_score=0.5,
            uncertainty_notes="Valid note here.",
            limitations=[""],
        )

    with pytest.raises(ValidationError):
        ResearchTask(
            title="Valid research task title",
            domain=ResearchDomain.AI_ML,
            objective="Investigate calibration shifts across domain boundaries.",
            created_by="researcher",
            unexpected_field="disallowed",  # type: ignore[call-arg]
        )


def test_rejects_invalid_uncertainty_bounds() -> None:
    with pytest.raises(ValidationError):
        UncertaintyAssessment(
            confidence_score=1.2,
            uncertainty_notes="Out of range confidence.",
            limitations=["None."],
        )

    with pytest.raises(ValidationError):
        UncertaintyAssessment(
            confidence_score=0.5,
            confidence_interval=(0.9, 0.2),
            uncertainty_notes="Inverted confidence interval.",
            limitations=["None."],
        )

    with pytest.raises(ValidationError):
        UncertaintyAssessment(
            confidence_score=float("nan"),
            uncertainty_notes="NaN is not finite.",
            limitations=["None."],
        )


def test_rejects_unverified_hypothesis_marked_corroborated() -> None:
    with pytest.raises(ScientificIntegrityError):
        Hypothesis(
            task_id=uuid4(),
            statement="Quantum circuit depth can be halved with zero fidelity penalty.",
            rationale="Gate fusion eliminates idle rotations.",
            falsification_criteria="Refuted if process fidelity drops > 0.1%.",
            uncertainty=_valid_uncertainty(),
            status=HypothesisStatus.CORROBORATED,
            verification_id=None,
        )


def test_rejects_invalid_hypothesis_and_task_state_transitions() -> None:
    task = ResearchTask(
        title="Robotics PID damping study",
        domain=ResearchDomain.ROBOTICS_ENGINEERING,
        objective="Analyze actuator overshoot under payload variance.",
        created_by="robotics.lead",
    )
    with pytest.raises(StateTransitionError):
        task.transition_to(TaskStatus.COMPLETED)

    hypothesis = Hypothesis(
        task_id=task.task_id,
        statement="Feedforward torque compensation halves overshoot under 2kg payload.",
        rationale="Gravity model cancels steady-state torque lag.",
        falsification_criteria="Refuted if overshoot remains > 50% of baseline.",
        uncertainty=_valid_uncertainty(),
    )
    with pytest.raises(StateTransitionError):
        hypothesis.transition_to(HypothesisStatus.CORROBORATED, verification_id=uuid4())


def test_rejects_negative_result_marked_supporting() -> None:
    source = EvidenceSource(
        source_id="lab://trial-12",
        title="Negative Screening Log",
        author_or_instrument="Spectrometer A",
        published_or_recorded_at=datetime.now(tz=UTC),
        reliability=SourceReliability.HIGH,
    )
    with pytest.raises(ScientificIntegrityError):
        EvidenceRecord(
            task_id=uuid4(),
            evidence_type=EvidenceType.NEGATIVE_RESULT,
            summary="No spectral shift observed across all 10 concentrations.",
            supports_hypothesis=True,
            source=source,
            uncertainty=_valid_uncertainty(),
            limitations=["Room temperature only."],
        )


def test_rejects_failed_experiment_without_reason_or_succeeded_with_reason() -> None:
    repro = ReproducibilitySpec(
        deterministic=True,
        random_seed=1,
        environment_spec="python-3.12",
        code_revision="abc123",
    )
    sbx = SandboxPolicy(sandbox_id="sbx-1")

    with pytest.raises(ScientificIntegrityError):
        ExperimentRecord(
            task_id=uuid4(),
            hypothesis_id=uuid4(),
            title="Failed run missing failure_reason",
            protocol="Run simulation until convergence or divergence.",
            status=ExperimentStatus.FAILED,
            reproducibility=repro,
            sandbox_policy=sbx,
            limitations=["Limited to 100 steps."],
        )

    with pytest.raises(ScientificIntegrityError):
        ExperimentRecord(
            task_id=uuid4(),
            hypothesis_id=uuid4(),
            title="Succeeded run carrying failure_reason",
            protocol="Run simulation until convergence.",
            status=ExperimentStatus.SUCCEEDED,
            reproducibility=repro,
            sandbox_policy=sbx,
            failure_reason="Should not be present on succeeded run.",
            limitations=["Limited to 100 steps."],
        )

    with pytest.raises(ScientificIntegrityError):
        ExperimentRecord(
            task_id=uuid4(),
            hypothesis_id=uuid4(),
            title="Succeeded run missing limitations",
            protocol="Run simulation until convergence.",
            status=ExperimentStatus.SUCCEEDED,
            reproducibility=repro,
            sandbox_policy=sbx,
            limitations=[],
        )


def test_rejects_non_reproducible_verified_result_and_unverified_discovery() -> None:
    task_id = uuid4()
    hyp_id = uuid4()

    with pytest.raises(ScientificIntegrityError):
        VerificationResult(
            task_id=task_id,
            hypothesis_id=hyp_id,
            status=VerificationStatus.VERIFIED,
            reproducible=False,
            replication_count=2,
            checks=[
                VerificationCheck(
                    check_name="repro",
                    passed=True,
                    details="Check passed superficially.",
                )
            ],
            uncertainty=_valid_uncertainty(),
            limitations=["Non-reproducible."],
            verified_by="auditor",
        )

    hypothesis = Hypothesis(
        task_id=task_id,
        statement="Novel catalyst lowers activation barrier by 12 kJ/mol.",
        rationale="Ligand geometry stabilizes transition state.",
        falsification_criteria="Refuted if calorimetry shows barrier reduction < 12 kJ/mol.",
        uncertainty=_valid_uncertainty(),
    )
    verification = VerificationResult(
        task_id=task_id,
        hypothesis_id=hyp_id,
        status=VerificationStatus.NEEDS_REPLICATION,
        reproducible=False,
        replication_count=1,
        checks=[
            VerificationCheck(
                check_name="replication",
                passed=False,
                details="Only 1 replication completed.",
            )
        ],
        uncertainty=_valid_uncertainty(),
        limitations=["Needs second independent replication."],
        verified_by="auditor",
    )

    engine = VerificationEngine()
    with pytest.raises(ScientificIntegrityError):
        engine.accept_discovery(
            title="Premature unverified discovery",
            hypothesis=hypothesis,
            verification=verification,
            supporting_evidence_ids=[uuid4()],
            replicated_experiment_ids=[uuid4()],
            actor="researcher",
        )


def test_rejects_offensive_cyber_intent_missing_auth_and_hardcoded_secrets() -> None:
    with pytest.raises(SecurityPolicyError):
        ResearchTask(
            title="Cybersecurity defense research without authorization",
            domain=ResearchDomain.CYBERSECURITY_DEFENSE,
            objective="Analyze firewall log anomalies in defensive telemetry pipelines.",
            created_by="analyst",
        )

    with pytest.raises(SecurityPolicyError):
        ResearchTask(
            title="Build ransomware payload testing harness",
            domain=ResearchDomain.COMPUTER_SCIENCE_ALGORITHMS,
            objective="Generate malware artifacts for bypassing endpoint controls.",
            created_by="bad.actor",
        )

    with pytest.raises(SecurityPolicyError):
        ResearchTask(
            title="Benchmark API latency with embedded key",
            domain=ResearchDomain.AI_ML,
            objective="Use key sk-1234567890ABCDEFGHIJKLMNOPQRST inside research prompt.",
            created_by="careless.dev",
        )


def test_rejects_production_change_without_valid_human_approval_and_unsafe_prod_config() -> None:
    with pytest.raises(ConfigurationError):
        load_config(
            {
                "GHOST_ENV": "production",
                "GHOST_REQUIRE_HUMAN_APPROVAL": "false",
            }
        )

    now = datetime.now(tz=UTC)
    expired = HumanApprovalRecord(
        approver="lead",
        scope="production_change",
        rationale="Expired approval should be rejected by security policy.",
        approved_at=now - timedelta(hours=3),
        expires_at=now - timedelta(hours=1),
    )

    from ghost_ai.security import SecurityPolicy

    with pytest.raises(SecurityPolicyError):
        SecurityPolicy.authorize_operation(
            classification=OperationClassification.PRODUCTION_CHANGE,
            approval=None,
            require_human_approval=True,
        )

    with pytest.raises(SecurityPolicyError):
        SecurityPolicy.authorize_operation(
            classification=OperationClassification.PRODUCTION_CHANGE,
            approval=expired,
            require_human_approval=True,
            at_time=now,
        )
