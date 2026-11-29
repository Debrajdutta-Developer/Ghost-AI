"""Core VerificationEngine enforcing reproducible scientific integrity rules."""

from __future__ import annotations

from collections.abc import Sequence

from ghost_ai.core.config import GhostConfig
from ghost_ai.core.exceptions import ScientificIntegrityError
from ghost_ai.core.history import HistoryEventType, ResearchHistoryLog
from ghost_ai.core.logging import get_logger
from ghost_ai.core.models import UncertaintyAssessment
from ghost_ai.evidence.models import EvidenceRecord, EvidenceType
from ghost_ai.experiments.models import ExperimentRecord, ExperimentStatus
from ghost_ai.research.hypotheses import Hypothesis, HypothesisStatus
from ghost_ai.research.tasks import ResearchTask
from ghost_ai.security.policy import (
    HumanApprovalRecord,
    OperationClassification,
    SecurityPolicy,
)
from ghost_ai.verification.models import (
    DiscoveryClaim,
    VerificationCheck,
    VerificationResult,
    VerificationStatus,
)


class VerificationEngine:
    """Evaluates hypotheses against evidence and experiments prior to discovery acceptance."""

    def __init__(
        self,
        *,
        config: GhostConfig | None = None,
        history_log: ResearchHistoryLog | None = None,
    ) -> None:
        self.config = config or GhostConfig()
        self.history_log = history_log
        self._logger = get_logger("verification.engine")

    def evaluate_hypothesis(
        self,
        *,
        task: ResearchTask,
        hypothesis: Hypothesis,
        evidence_records: Sequence[EvidenceRecord],
        experiments: Sequence[ExperimentRecord],
        verified_by: str,
        min_replications: int | None = None,
    ) -> VerificationResult:
        """Verify whether a hypothesis is reproducibly supported by evidence and experiments."""
        if hypothesis.task_id != task.task_id:
            raise ScientificIntegrityError("Hypothesis task_id does not match ResearchTask.")

        required_replications = (
            min_replications
            if min_replications is not None
            else self.config.min_replications_for_discovery
        )
        if required_replications < 1:
            raise ScientificIntegrityError("min_replications must be at least 1.")

        checks: list[VerificationCheck] = []
        collected_limitations: list[str] = list(hypothesis.uncertainty.limitations)

        # 1. Scope & linkage check
        misaligned_evidence = [
            ev.evidence_id
            for ev in evidence_records
            if ev.task_id != task.task_id
            or (ev.hypothesis_id is not None and ev.hypothesis_id != hypothesis.hypothesis_id)
        ]
        misaligned_experiments = [
            exp.experiment_id
            for exp in experiments
            if exp.task_id != task.task_id or exp.hypothesis_id != hypothesis.hypothesis_id
        ]
        linkage_ok = not misaligned_evidence and not misaligned_experiments
        checks.append(
            VerificationCheck(
                check_name="entity_linkage",
                passed=linkage_ok,
                details=(
                    "All evidence and experiments match task_id and hypothesis_id."
                    if linkage_ok
                    else "Detected evidence or experiment records belonging to another task/hypothesis."
                ),
            )
        )

        # 2. Evidence provenance and contradiction check
        supporting = [ev for ev in evidence_records if ev.supports_hypothesis is True]
        contradicting = [
            ev
            for ev in evidence_records
            if ev.supports_hypothesis is False or ev.evidence_type == EvidenceType.NEGATIVE_RESULT
        ]
        for ev in evidence_records:
            collected_limitations.extend(ev.limitations)

        evidence_ok = len(supporting) >= 1 and len(contradicting) == 0
        checks.append(
            VerificationCheck(
                check_name="evidence_sufficiency_and_consistency",
                passed=evidence_ok,
                details=(
                    f"Supporting evidence count={len(supporting)}, contradicting/negative count={len(contradicting)}."
                ),
            )
        )

        # 3. Sandbox compliance & reproducible experiment check
        succeeded_experiments = [
            exp for exp in experiments if exp.status == ExperimentStatus.SUCCEEDED
        ]
        failed_experiments = [
            exp
            for exp in experiments
            if exp.status in {ExperimentStatus.FAILED, ExperimentStatus.ABORTED}
        ]
        for exp in experiments:
            exp.sandbox_policy.validate_for_mode(self.config.sandbox_mode)
            collected_limitations.extend(exp.limitations)
            if exp.failure_reason:
                collected_limitations.append(
                    f"Failed/aborted experiment '{exp.title}': {exp.failure_reason}"
                )

        reproducible_successes = [
            exp for exp in succeeded_experiments if exp.reproducibility.deterministic
        ]
        replication_count = len(reproducible_successes)
        reproducible = replication_count >= required_replications

        checks.append(
            VerificationCheck(
                check_name="reproducibility_and_replication",
                passed=reproducible,
                details=(
                    f"Deterministic succeeded replications={replication_count}, required={required_replications}, "
                    f"failed_or_aborted={len(failed_experiments)}."
                ),
            )
        )

        # 4. Limitations and uncertainty disclosure check
        deduped_limitations = list(dict.fromkeys(item.strip() for item in collected_limitations if item.strip()))
        limitations_ok = len(deduped_limitations) >= 1
        checks.append(
            VerificationCheck(
                check_name="limitations_documented",
                passed=limitations_ok,
                details=(
                    f"Documented {len(deduped_limitations)} distinct limitations."
                    if limitations_ok
                    else "No limitations documented across hypothesis, evidence, or experiments."
                ),
            )
        )

        # Determine final verification status conservatively
        if not linkage_ok or len(contradicting) > 0:
            status = VerificationStatus.REJECTED
        elif len(supporting) == 0 or (replication_count == 0 and len(failed_experiments) > 0):
            status = VerificationStatus.REJECTED if len(failed_experiments) > 0 else VerificationStatus.INCONCLUSIVE
        elif not reproducible:
            status = VerificationStatus.NEEDS_REPLICATION
        elif not limitations_ok:
            status = VerificationStatus.INCONCLUSIVE
        else:
            status = VerificationStatus.VERIFIED

        # Compute conservative confidence score grounded in evidence & replication coverage
        if status == VerificationStatus.VERIFIED:
            confidence = hypothesis.uncertainty.confidence_score
        else:
            confidence = min(hypothesis.uncertainty.confidence_score, 0.49)

        if not deduped_limitations:
            deduped_limitations = ["Verification could not establish full boundary limitations."]

        result = VerificationResult(
            task_id=task.task_id,
            hypothesis_id=hypothesis.hypothesis_id,
            status=status,
            reproducible=reproducible,
            replication_count=replication_count,
            checks=checks,
            uncertainty=UncertaintyAssessment(
                confidence_score=confidence,
                confidence_interval=hypothesis.uncertainty.confidence_interval,
                uncertainty_notes=hypothesis.uncertainty.uncertainty_notes,
                limitations=deduped_limitations,
            ),
            limitations=deduped_limitations,
            verified_by=verified_by,
        )

        self._logger.info(
            "Verification evaluation completed.",
            extra={
                "context": {
                    "task_id": str(task.task_id),
                    "hypothesis_id": str(hypothesis.hypothesis_id),
                    "verification_id": str(result.verification_id),
                    "status": result.status.value,
                    "replication_count": replication_count,
                }
            },
        )

        if self.history_log is not None:
            self.history_log.record(
                event_type=HistoryEventType.VERIFICATION_COMPLETED,
                actor=verified_by,
                task_id=task.task_id,
                entity_id=result.verification_id,
                summary=f"Verification completed with status '{result.status.value}'.",
                details={
                    "hypothesis_id": str(hypothesis.hypothesis_id),
                    "replication_count": replication_count,
                    "reproducible": reproducible,
                },
            )

        return result

    def accept_discovery(
        self,
        *,
        title: str,
        hypothesis: Hypothesis,
        verification: VerificationResult,
        supporting_evidence_ids: Sequence[EvidenceRecord] | Sequence,
        replicated_experiment_ids: Sequence[ExperimentRecord] | Sequence,
        actor: str,
        operation_classification: OperationClassification = OperationClassification.READ_ONLY_ANALYSIS,
        human_approval: HumanApprovalRecord | None = None,
    ) -> DiscoveryClaim:
        """Accept a DiscoveryClaim only if reproducible verification and security gates pass."""
        if verification.hypothesis_id != hypothesis.hypothesis_id:
            raise ScientificIntegrityError(
                "VerificationResult does not correspond to the given Hypothesis."
            )

        if verification.status != VerificationStatus.VERIFIED:
            raise ScientificIntegrityError(
                f"Cannot accept an unverified hypothesis as a discovery (status={verification.status.value})."
            )

        if not verification.reproducible:
            raise ScientificIntegrityError(
                "Cannot accept discovery without confirmed reproducibility."
            )

        if verification.replication_count < self.config.min_replications_for_discovery:
            raise ScientificIntegrityError(
                f"Discovery requires at least {self.config.min_replications_for_discovery} replications."
            )

        if hypothesis.status != HypothesisStatus.CORROBORATED:
            raise ScientificIntegrityError(
                "Hypothesis must be transitioned to CORROBORATED with verification link before discovery acceptance."
            )

        if hypothesis.verification_id != verification.verification_id:
            raise ScientificIntegrityError(
                "Hypothesis verification_id does not match the supplied VerificationResult."
            )

        SecurityPolicy.authorize_operation(
            classification=operation_classification,
            approval=human_approval,
            require_human_approval=self.config.require_human_approval,
        )

        ev_ids = [
            item.evidence_id if isinstance(item, EvidenceRecord) else item
            for item in supporting_evidence_ids
        ]
        exp_ids = [
            item.experiment_id if isinstance(item, ExperimentRecord) else item
            for item in replicated_experiment_ids
        ]

        claim = DiscoveryClaim(
            task_id=hypothesis.task_id,
            hypothesis_id=hypothesis.hypothesis_id,
            verification_id=verification.verification_id,
            title=title,
            statement=hypothesis.statement,
            supporting_evidence_ids=ev_ids,
            replicated_experiment_ids=exp_ids,
            uncertainty=verification.uncertainty,
            limitations=verification.limitations,
            human_approval=human_approval,
        )

        if self.history_log is not None:
            self.history_log.record(
                event_type=HistoryEventType.DISCOVERY_ACCEPTED,
                actor=actor,
                task_id=hypothesis.task_id,
                entity_id=claim.discovery_id,
                summary=f"Accepted verified discovery '{claim.title}'.",
                details={
                    "hypothesis_id": str(hypothesis.hypothesis_id),
                    "verification_id": str(verification.verification_id),
                },
            )

        return claim
