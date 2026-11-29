"""Custom exceptions for GHOST AI core invariants and policies."""

from __future__ import annotations


class GhostAIError(Exception):
    """Base exception for all GHOST AI domain errors."""


class ScientificIntegrityError(GhostAIError):
    """Raised when an operation violates scientific rigor or verification rules."""


class SecurityPolicyError(GhostAIError):
    """Raised when an operation violates sandbox, authorization, or safety rules."""


class StateTransitionError(GhostAIError):
    """Raised when an invalid lifecycle transition is attempted."""


class ConfigurationError(GhostAIError):
    """Raised when environment configuration is invalid or unsafe."""
