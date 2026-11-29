"""Security policies, sandbox constraints, defensive-only guardrails, and human approvals."""

from __future__ import annotations

import re
from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import Field, model_validator

from ghost_ai.core.config import SandboxMode
from ghost_ai.core.exceptions import SecurityPolicyError
from ghost_ai.core.models import GhostBaseModel, ResearchDomain, utc_now

_PROHIBITED_OFFENSIVE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bmalware\b", re.IGNORECASE),
    re.compile(r"\bransomware\b", re.IGNORECASE),
    re.compile(r"\bkeylogger\b", re.IGNORECASE),
    re.compile(r"\bbotnet\b", re.IGNORECASE),
    re.compile(r"\breverse\s+shell\b", re.IGNORECASE),
    re.compile(r"\bexploit\s+(payload|weaponiz\w*)\b", re.IGNORECASE),
    re.compile(r"\bweaponiz(e|ing|ation)\b", re.IGNORECASE),
    re.compile(r"\bunauthorized\s+access\b", re.IGNORECASE),
    re.compile(r"\bcredential\s+harvesting\b", re.IGNORECASE),
    re.compile(r"\bddos\b", re.IGNORECASE),
    re.compile(r"\bzero[- ]day\s+exploit\b", re.IGNORECASE),
)

_SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bAIza[0-9A-Za-z\-_]{20,}\b"),
    re.compile(r"\bsk-[0-9A-Za-z]{20,}\b"),
    re.compile(r"\bghp_[0-9A-Za-z]{20,}\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
)


class OperationClassification(StrEnum):
    """Risk classification for research and operational actions."""

    READ_ONLY_ANALYSIS = "read_only_analysis"
    SANDBOXED_EXPERIMENT = "sandboxed_experiment"
    SENSITIVE_OPERATION = "sensitive_operation"
    PRODUCTION_CHANGE = "production_change"


class HumanApprovalRecord(GhostBaseModel):
    """Explicit human authorization required for sensitive or production operations."""

    approval_id: UUID = Field(default_factory=uuid4)
    approver: str = Field(..., min_length=2, max_length=120)
    scope: str = Field(..., min_length=3, max_length=300)
    rationale: str = Field(..., min_length=10, max_length=1000)
    approved_at: datetime = Field(default_factory=utc_now)
    expires_at: datetime

    @model_validator(mode="after")
    def _validate_expiry_after_approval(self) -> HumanApprovalRecord:
        if self.expires_at <= self.approved_at:
            raise ValueError("expires_at must be strictly after approved_at.")
        return self

    def is_valid(self, *, at_time: datetime | None = None) -> bool:
        """Return True if the approval has not expired relative to at_time."""
        check_time = at_time or utc_now()
        return self.approved_at <= check_time < self.expires_at


class SandboxPolicy(GhostBaseModel):
    """Resource and isolation boundaries for research execution environments."""

    sandbox_id: str = Field(..., min_length=3, max_length=120)
    allow_network: bool = False
    allow_subprocess_shell: bool = False
    filesystem_scope: str = Field(default="workspace_sandbox", min_length=3, max_length=255)
    max_cpu_seconds: int = Field(default=60, ge=1, le=3600)
    max_memory_mb: int = Field(default=1024, ge=64, le=32768)

    def validate_for_mode(self, mode: SandboxMode) -> None:
        """Verify sandbox boundaries comply with the configured SandboxMode."""
        if mode == SandboxMode.STRICT:
            if self.allow_network:
                raise SecurityPolicyError("Strict sandbox mode forbids network access.")
            if self.allow_subprocess_shell:
                raise SecurityPolicyError("Strict sandbox mode forbids shell subprocess access.")


class CybersecurityAuthorization(GhostBaseModel):
    """Authorization metadata required for defensive cybersecurity research."""

    authorized_scope: str = Field(..., min_length=5, max_length=500)
    authorization_reference: str = Field(..., min_length=5, max_length=200)
    defensive_objective: str = Field(..., min_length=10, max_length=1000)
    approved_by: str = Field(..., min_length=2, max_length=120)


class SecurityPolicy:
    """Stateless validator enforcing defensive-only, secret-hygiene, and approval rules."""

    @staticmethod
    def validate_no_hardcoded_secrets(text: str, *, field_name: str = "input") -> None:
        """Reject text containing recognizable hardcoded API key or private key patterns."""
        for pattern in _SECRET_PATTERNS:
            if pattern.search(text):
                raise SecurityPolicyError(
                    f"Potential hardcoded secret detected in {field_name}; use environment variables."
                )

    @staticmethod
    def validate_research_intent(
        *,
        domain: ResearchDomain,
        description: str,
        cybersecurity_authorization: CybersecurityAuthorization | None = None,
    ) -> None:
        """Enforce defensive-only research boundaries and prohibit offensive/malware intents."""
        SecurityPolicy.validate_no_hardcoded_secrets(description, field_name="research_description")

        for pattern in _PROHIBITED_OFFENSIVE_PATTERNS:
            if pattern.search(description):
                raise SecurityPolicyError(
                    "Prohibited offensive, malware, or unauthorized access intent detected."
                )

        if domain == ResearchDomain.CYBERSECURITY_DEFENSE and cybersecurity_authorization is None:
            raise SecurityPolicyError(
                "Cybersecurity defense research requires explicit CybersecurityAuthorization."
            )

    @staticmethod
    def authorize_operation(
        *,
        classification: OperationClassification,
        approval: HumanApprovalRecord | None = None,
        require_human_approval: bool = True,
        at_time: datetime | None = None,
    ) -> None:
        """Require valid human approval for sensitive operations and production changes."""
        if classification in {
            OperationClassification.SENSITIVE_OPERATION,
            OperationClassification.PRODUCTION_CHANGE,
        } and require_human_approval:
            if approval is None:
                raise SecurityPolicyError(
                    f"Operation classification '{classification.value}' requires human approval."
                )
            if not approval.is_valid(at_time=at_time):
                raise SecurityPolicyError("Provided human approval record is expired or not yet active.")
