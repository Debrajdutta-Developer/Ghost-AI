"""GHOST AI — Evidence-based scientific, mathematical, and engineering research platform."""

from ghost_ai.core import (
    Assumption,
    ConfigurationError,
    Environment,
    FactStatement,
    GhostAIError,
    GhostConfig,
    HistoryEventType,
    ResearchDomain,
    ResearchHistoryEntry,
    ResearchHistoryLog,
    SandboxMode,
    ScientificIntegrityError,
    SecurityPolicyError,
    StateTransitionError,
    UncertaintyAssessment,
    configure_logging,
    get_logger,
    load_config,
)

__version__ = "0.1.0"

__all__ = [
    "Assumption",
    "ConfigurationError",
    "Environment",
    "FactStatement",
    "GhostAIError",
    "GhostConfig",
    "HistoryEventType",
    "ResearchDomain",
    "ResearchHistoryEntry",
    "ResearchHistoryLog",
    "SandboxMode",
    "ScientificIntegrityError",
    "SecurityPolicyError",
    "StateTransitionError",
    "UncertaintyAssessment",
    "__version__",
    "configure_logging",
    "get_logger",
    "load_config",
]
