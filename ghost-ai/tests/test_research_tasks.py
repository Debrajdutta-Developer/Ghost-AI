"""Tests for valid ResearchTask models, domains, fact/assumption separation, and transitions."""

from __future__ import annotations

import pytest

from ghost_ai.core import Assumption, FactStatement, ResearchDomain
from ghost_ai.research import ResearchTask, TaskPriority, TaskStatus
from ghost_ai.security import CybersecurityAuthorization


@pytest.mark.parametrize(
    "domain",
    [
        ResearchDomain.MATHEMATICS_THEORETICAL,
        ResearchDomain.PHYSICS_QUANTUM,
        ResearchDomain.CHEMISTRY_BIOLOGY,
        ResearchDomain.AI_ML,
        ResearchDomain.COMPUTER_SCIENCE_ALGORITHMS,
        ResearchDomain.ROBOTICS_ENGINEERING,
    ],
)
def test_valid_research_task_across_scientific_domains(domain: ResearchDomain) -> None:
    fact = FactStatement(
        statement="Fourier transform preserves L2 norm up to normalization constants.",
        source_reference="Rudin, Functional Analysis, Ch. 7",
    )
    assumption = Assumption(
        statement="Input signal energy decays exponentially beyond cutoff frequency.",
        rationale="Band-limited sensor hardware enforces low-pass attenuation.",
        impact_if_violated="Aliasing error invalidates sampling bound.",
    )

    task = ResearchTask(
        title=f"Investigate boundary stability in {domain.value}",
        domain=domain,
        objective="Formulate and verify quantitative error bounds under bounded perturbation.",
        priority=TaskPriority.HIGH,
        known_facts=[fact],
        assumptions=[assumption],
        limitations=["Bounded to finite-dimensional approximations."],
        created_by="lead.researcher",
    )

    assert task.domain == domain
    assert task.status == TaskStatus.PROPOSED
    assert len(task.known_facts) == 1
    assert len(task.assumptions) == 1
    assert task.known_facts[0].source_reference == "Rudin, Functional Analysis, Ch. 7"


def test_valid_cybersecurity_defense_task_with_authorization() -> None:
    auth = CybersecurityAuthorization(
        authorized_scope="Isolated lab VLAN 10.200.0.0/24",
        authorization_reference="SEC-AUTH-2026-041",
        defensive_objective="Measure anomaly detector recall on benign and synthetic replay logs.",
        approved_by="ciso.office",
    )

    task = ResearchTask(
        title="Evaluate defensive telemetry classifier false-negative bounds",
        domain=ResearchDomain.CYBERSECURITY_DEFENSE,
        objective="Measure defensive IDS precision and recall on authorized synthetic lab traces.",
        cybersecurity_authorization=auth,
        created_by="defensive.analyst",
    )

    assert task.domain == ResearchDomain.CYBERSECURITY_DEFENSE
    assert task.cybersecurity_authorization is not None
    assert task.cybersecurity_authorization.authorization_reference == "SEC-AUTH-2026-041"


def test_valid_research_task_lifecycle_transitions() -> None:
    task = ResearchTask(
        title="Quantum error mitigation threshold study",
        domain=ResearchDomain.PHYSICS_QUANTUM,
        objective="Evaluate zero-noise extrapolation stability across depolarizing noise profiles.",
        created_by="quantum.team",
    )

    task.transition_to(TaskStatus.ACTIVE)
    assert task.status == TaskStatus.ACTIVE

    task.transition_to(TaskStatus.UNDER_VERIFICATION)
    assert task.status == TaskStatus.UNDER_VERIFICATION

    task.transition_to(TaskStatus.COMPLETED)
    assert task.status == TaskStatus.COMPLETED
