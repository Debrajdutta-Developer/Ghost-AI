"""Tests for valid Hypothesis models and verification-gated transitions."""

from __future__ import annotations

from uuid import uuid4

from ghost_ai.core import Assumption, UncertaintyAssessment
from ghost_ai.research import Hypothesis, HypothesisStatus


def test_valid_hypothesis_creation_and_falsifiability() -> None:
    task_id = uuid4()
    fact_id = uuid4()
    assumption = Assumption(
        statement="Gradient noise remains sub-Gaussian across mini-batches.",
        rationale="Batch normalization bounds activation variance.",
        impact_if_violated="Convergence rate degrades from O(1/sqrt(T)) to unverified.",
    )
    uncertainty = UncertaintyAssessment(
        confidence_score=0.62,
        confidence_interval=(0.55, 0.70),
        uncertainty_notes="Evaluated only on convex synthetic benchmarks so far.",
        limitations=["Requires Lipschitz-continuous loss landscape."],
    )

    hypothesis = Hypothesis(
        task_id=task_id,
        statement="Adaptive spectral clipping reduces step variance by at least 15% without increasing bias.",
        rationale="Bounding the top singular values stabilizes update norms under heavy-tailed gradients.",
        falsification_criteria="Refuted if variance reduction is < 15% or validation loss worsens across 3 seeds.",
        assumptions=[assumption],
        supporting_fact_ids=[fact_id],
        uncertainty=uncertainty,
    )

    assert hypothesis.status == HypothesisStatus.DRAFT
    assert hypothesis.is_discovery_eligible() is False


def test_valid_hypothesis_transitions_including_corroboration_with_verification() -> None:
    hypothesis = Hypothesis(
        task_id=uuid4(),
        statement="Sparse block-Krylov preconditioning cuts solver iterations by 25% on SPD matrices.",
        rationale="Coarse spectral deflation removes low-frequency error modes.",
        falsification_criteria="Refuted if iteration count drops by less than 25% on SuiteSparse test set.",
        uncertainty=UncertaintyAssessment(
            confidence_score=0.81,
            uncertainty_notes="Empirical variation across matrix condition numbers.",
            limitations=["Tested on symmetric positive definite matrices up to 1e6 rank."],
        ),
    )

    hypothesis.transition_to(HypothesisStatus.PROPOSED)
    hypothesis.transition_to(HypothesisStatus.UNDER_TEST)
    verification_id = uuid4()
    hypothesis.transition_to(HypothesisStatus.CORROBORATED, verification_id=verification_id)

    assert hypothesis.status == HypothesisStatus.CORROBORATED
    assert hypothesis.verification_id == verification_id
    assert hypothesis.is_discovery_eligible() is True


def test_valid_hypothesis_refutation_transition() -> None:
    hypothesis = Hypothesis(
        task_id=uuid4(),
        statement="Uniform pruning at 90% sparsity preserves calibration error within 1%.",
        rationale="Redundant weights may cancel out in wide layers.",
        falsification_criteria="Refuted if ECE increases by > 1% on held-out calibration split.",
        uncertainty=UncertaintyAssessment(
            confidence_score=0.25,
            uncertainty_notes="High calibration sensitivity observed in preliminary runs.",
            limitations=["Observed on 7B-parameter transformer calibration suite."],
        ),
    )

    hypothesis.transition_to(HypothesisStatus.PROPOSED)
    hypothesis.transition_to(HypothesisStatus.UNDER_TEST)
    hypothesis.transition_to(HypothesisStatus.REFUTED)

    assert hypothesis.status == HypothesisStatus.REFUTED
    assert hypothesis.is_discovery_eligible() is False
