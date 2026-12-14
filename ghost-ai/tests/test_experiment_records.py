"""Tests for valid ExperimentRecord models including succeeded and failed experiments."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from ghost_ai.experiments import (
    ExperimentParameter,
    ExperimentRecord,
    ExperimentStatus,
    ReproducibilitySpec,
)
from ghost_ai.security import SandboxPolicy


def test_valid_succeeded_experiment_record() -> None:
    start = datetime(2026, 11, 10, 10, 0, tzinfo=UTC)
    end = start + timedelta(minutes=12)

    exp = ExperimentRecord(
        task_id=uuid4(),
        hypothesis_id=uuid4(),
        title="Verify deterministic numerical integrator conservation error",
        protocol="Integrate 2-body Hamiltonian over 10^6 symplectic steps and log energy drift.",
        status=ExperimentStatus.SUCCEEDED,
        parameters=[
            ExperimentParameter(name="step_size", value=0.001, unit="s"),
            ExperimentParameter(name="steps", value=1_000_000),
        ],
        reproducibility=ReproducibilitySpec(
            deterministic=True,
            random_seed=42,
            environment_spec="python-3.12; strict-ieee754",
            code_revision="deadbeef1234",
        ),
        sandbox_policy=SandboxPolicy(sandbox_id="sbx-math-01", allow_network=False),
        metrics={"max_energy_drift": 1.2e-9, "runtime_seconds": 4.8},
        limitations=["Tested in double precision only without relativistic corrections."],
        started_at=start,
        completed_at=end,
    )

    assert exp.status == ExperimentStatus.SUCCEEDED
    assert exp.failure_reason is None
    assert exp.reproducibility.deterministic is True


def test_valid_failed_experiment_record_is_tracked_with_reason_and_limitations() -> None:
    exp = ExperimentRecord(
        task_id=uuid4(),
        hypothesis_id=uuid4(),
        title="High-stiffness PDE solver stability trial",
        protocol="Run explicit Euler integrator at dt=0.05 on stiff reaction-diffusion grid.",
        status=ExperimentStatus.FAILED,
        reproducibility=ReproducibilitySpec(
            deterministic=True,
            random_seed=7,
            environment_spec="python-3.12; sandbox-cpu",
            code_revision="cafebabe5678",
        ),
        sandbox_policy=SandboxPolicy(sandbox_id="sbx-pde-02", allow_network=False),
        metrics={"diverged_at_step": 142.0},
        failure_reason="Numerical overflow triggered CFL instability condition above dt=0.01.",
        limitations=["Explicit scheme unsuited for stiff diffusion regimes without sub-stepping."],
    )

    assert exp.status == ExperimentStatus.FAILED
    assert "CFL instability" in (exp.failure_reason or "")
    assert len(exp.limitations) == 1
