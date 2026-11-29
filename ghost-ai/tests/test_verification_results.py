"""Tests for VerificationResult, VerificationEngine, and DiscoveryClaim gating."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from ghost_ai.core import (
    GhostConfig,
    HistoryEventType,
    ResearchDomain,
    ResearchHistoryLog,
    UncertaintyAssessment,
)
from ghost_ai.evidence import EvidenceRecord, EvidenceSource, EvidenceType, SourceReliability
from ghost_ai.experiments import ExperimentRecord, ExperimentStatus, ReproducibilitySpec
from ghost_ai.research import Hypothesis, HypothesisStatus, ResearchTask
from ghost_ai.security import HumanApprovalRecord, OperationClassification, SandboxPolicy
from ghost_ai.verification import VerificationEngine, VerificationStatus


def _build_research_context():
    task = ResearchTask(
        title="Verify cache-oblivious matrix transpose speedup",
        domain=ResearchDomain.COMPUTER_SCIENCE_ALGORITHMS,
        objective="Measure L1 cache misses and wall-clock throughput on square matrices.",
        created_by="algo.researcher",
    )
    hypothesis = Hypothesis(
        task_id=task.task_id,
        statement="Recursive block transpose reduces L1 cache misses by >= 30% for N >= 4096.",
        rationale="Divide-and-conquer partitioning fits working tiles inside L1 cache capacity.",
        falsification_criteria="Refuted if cache miss reduction is < 30% on deterministic simulator.",
        uncertainty=UncertaintyAssessment(
            confidence_score=0.86,
            confidence_interval=(0.80, 0.92),
            uncertainty_notes="Measured on simulated 32KB L1 cache hierarchy.",
            limitations=["Assumes row-major contiguous memory allocation."],
        ),
    )
    hypothesis.transition_to(HypothesisStatus.PROPOSED)
    hypothesis.transition_to(HypothesisStatus.UNDER_TEST)

    source = EvidenceSource(
        source_id="sim://cachegrind/run-901",
        title="Deterministic Cache Simulator Trace",
        author_or_instrument="CacheSim v4",
        published_or_recorded_at=datetime(2026, 11, 15, 12, 0, tzinfo=UTC),
        reliability=SourceReliability.HIGH,
    )
    evidence = EvidenceRecord(
        task_id=task.task_id,
        hypothesis_id=hypothesis.hypothesis_id,
        evidence_type=EvidenceType.SIMULATION_OUTPUT,
        summary="Cache miss rate dropped by 41.2% across N=4096 and N=8192 matrices.",
        supports_hypothesis=True,
        source=source,
        uncertainty=UncertaintyAssessment(
            confidence_score=0.89,
            uncertainty_notes="Deterministic simulator trace with fixed associativity.",
            limitations=["Single-thread simulation only."],
        ),
        limitations=["Ignores NUMA cross-socket latency."],
    )

    exp_1 = ExperimentRecord(
        task_id=task.task_id,
        hypothesis_id=hypothesis.hypothesis_id,
        title="Replication 1: N=4096 cache simulation",
        protocol="Execute recursive transpose simulation on N=4096 matrix with fixed seed.",
        status=ExperimentStatus.SUCCEEDED,
        reproducibility=ReproducibilitySpec(
            deterministic=True,
            random_seed=101,
            environment_spec="python-3.12; sandbox",
            code_revision="rev-001",
        ),
        sandbox_policy=SandboxPolicy(sandbox_id="sbx-cs-1"),
        metrics={"miss_reduction_pct": 41.2},
        limitations=["Single-core simulation."],
    )
    exp_2 = ExperimentRecord(
        task_id=task.task_id,
        hypothesis_id=hypothesis.hypothesis_id,
        title="Replication 2: N=8192 cache simulation",
        protocol="Execute recursive transpose simulation on N=8192 matrix with fixed seed.",
        status=ExperimentStatus.SUCCEEDED,
        reproducibility=ReproducibilitySpec(
            deterministic=True,
            random_seed=202,
            environment_spec="python-3.12; sandbox",
            code_revision="rev-001",
        ),
        sandbox_policy=SandboxPolicy(sandbox_id="sbx-cs-2"),
        metrics={"miss_reduction_pct": 43.0},
        limitations=["Single-core simulation."],
    )
    return task, hypothesis, evidence, exp_1, exp_2


def test_verification_engine_accepts_reproducible_discovery() -> None:
    task, hypothesis, evidence, exp_1, exp_2 = _build_research_context()
    history = ResearchHistoryLog()
    engine = VerificationEngine(config=GhostConfig(min_replications_for_discovery=2), history_log=history)

    verification = engine.evaluate_hypothesis(
        task=task,
        hypothesis=hypothesis,
        evidence_records=[evidence],
        experiments=[exp_1, exp_2],
        verified_by="verifier.bot",
    )

    assert verification.status == VerificationStatus.VERIFIED
    assert verification.reproducible is True
    assert verification.replication_count == 2
    assert all(check.passed for check in verification.checks)

    hypothesis.transition_to(
        HypothesisStatus.CORROBORATED, verification_id=verification.verification_id
    )

    now = datetime.now(tz=UTC)
    approval = HumanApprovalRecord(
        approver="principal.scientist",
        scope="discovery_publication",
        rationale="Reviewed deterministic replications and documented single-core limitation.",
        approved_at=now,
        expires_at=now + timedelta(hours=4),
    )

    claim = engine.accept_discovery(
        title="Cache-oblivious block transpose reduces L1 misses by >40%",
        hypothesis=hypothesis,
        verification=verification,
        supporting_evidence_ids=[evidence],
        replicated_experiment_ids=[exp_1, exp_2],
        actor="principal.scientist",
        operation_classification=OperationClassification.PRODUCTION_CHANGE,
        human_approval=approval,
    )

    assert claim.verification_id == verification.verification_id
    assert len(claim.replicated_experiment_ids) == 2
    events = history.list_entries(task_id=task.task_id)
    assert [e.event_type for e in events] == [
        HistoryEventType.VERIFICATION_COMPLETED,
        HistoryEventType.DISCOVERY_ACCEPTED,
    ]


def test_verification_requires_replication_when_under_threshold() -> None:
    task, hypothesis, evidence, exp_1, _ = _build_research_context()
    engine = VerificationEngine(config=GhostConfig(min_replications_for_discovery=2))

    verification = engine.evaluate_hypothesis(
        task=task,
        hypothesis=hypothesis,
        evidence_records=[evidence],
        experiments=[exp_1],
        verified_by="verifier.bot",
    )

    assert verification.status == VerificationStatus.NEEDS_REPLICATION
    assert verification.reproducible is False
    assert verification.replication_count == 1


def test_verification_rejects_hypothesis_with_contradicting_negative_evidence() -> None:
    task, hypothesis, evidence, exp_1, exp_2 = _build_research_context()
    negative_evidence = EvidenceRecord(
        task_id=task.task_id,
        hypothesis_id=hypothesis.hypothesis_id,
        evidence_type=EvidenceType.NEGATIVE_RESULT,
        summary="Hardware counter validation showed only 12% miss reduction due to hardware prefetching.",
        supports_hypothesis=False,
        source=EvidenceSource(
            source_id="lab://perf/counter-77",
            title="Hardware Perf Counter Audit",
            author_or_instrument="Linux perf rig",
            published_or_recorded_at=datetime(2026, 11, 16, 10, 0, tzinfo=UTC),
            reliability=SourceReliability.HIGH,
        ),
        uncertainty=UncertaintyAssessment(
            confidence_score=0.92,
            uncertainty_notes="Hardware prefetcher variance across 10 trials.",
            limitations=["Tested on x86_64 Zen4 microarchitecture."],
        ),
        limitations=["Hardware prefetcher active."],
    )

    engine = VerificationEngine()
    verification = engine.evaluate_hypothesis(
        task=task,
        hypothesis=hypothesis,
        evidence_records=[evidence, negative_evidence],
        experiments=[exp_1, exp_2],
        verified_by="verifier.bot",
    )

    assert verification.status == VerificationStatus.REJECTED
    assert verification.uncertainty.confidence_score <= 0.49
