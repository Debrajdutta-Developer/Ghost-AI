"""Tests for SandboxPolicy, HumanApprovalRecord, and ResearchHistoryLog."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from pydantic import ValidationError

from ghost_ai.core import (
    HistoryEventType,
    ResearchHistoryLog,
    SandboxMode,
    SecurityPolicyError,
)
from ghost_ai.security import HumanApprovalRecord, OperationClassification, SandboxPolicy, SecurityPolicy


def test_sandbox_policy_strict_mode_blocks_network_and_shell() -> None:
    strict_ok = SandboxPolicy(sandbox_id="sbx-clean", allow_network=False, allow_subprocess_shell=False)
    strict_ok.validate_for_mode(SandboxMode.STRICT)

    net_sbx = SandboxPolicy(sandbox_id="sbx-net", allow_network=True)
    with pytest.raises(SecurityPolicyError):
        net_sbx.validate_for_mode(SandboxMode.STRICT)

    shell_sbx = SandboxPolicy(sandbox_id="sbx-shell", allow_subprocess_shell=True)
    with pytest.raises(SecurityPolicyError):
        shell_sbx.validate_for_mode(SandboxMode.STRICT)


def test_human_approval_allows_valid_production_change() -> None:
    now = datetime.now(tz=UTC)
    approval = HumanApprovalRecord(
        approver="safety.officer",
        scope="production_change",
        rationale="Verified reproducibility checks and fallback constraints.",
        approved_at=now,
        expires_at=now + timedelta(minutes=30),
    )

    SecurityPolicy.authorize_operation(
        classification=OperationClassification.PRODUCTION_CHANGE,
        approval=approval,
        require_human_approval=True,
        at_time=now + timedelta(minutes=5),
    )


def test_research_history_log_is_append_only_and_immutable() -> None:
    history = ResearchHistoryLog()
    task_a = uuid4()
    task_b = uuid4()

    entry_1 = history.record(
        event_type=HistoryEventType.TASK_CREATED,
        actor="lead.researcher",
        task_id=task_a,
        summary="Initialized research task for quantum error mitigation.",
    )
    history.record(
        event_type=HistoryEventType.EXPERIMENT_FAILED,
        actor="runner.sandbox",
        task_id=task_b,
        summary="Recorded numerical divergence failure in baseline solver.",
    )

    assert len(history) == 2
    assert len(history.list_entries(task_id=task_a)) == 1
    assert len(history.list_entries(event_type=HistoryEventType.EXPERIMENT_FAILED)) == 1

    with pytest.raises(ValidationError):
        entry_1.summary = "Tampered summary"  # type: ignore[misc]
