"""Structured logging utilities with secret redaction for GHOST AI."""

from __future__ import annotations

import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any, TextIO

from ghost_ai.core.config import GhostConfig, LogFormat

_SENSITIVE_KEY_FRAGMENTS = (
    "secret",
    "token",
    "password",
    "passwd",
    "api_key",
    "apikey",
    "credential",
    "private_key",
    "authorization",
)


def redact_sensitive_fields(payload: Any) -> Any:
    """Recursively mask sensitive fields in structured log payloads."""
    if isinstance(payload, dict):
        sanitized: dict[str, Any] = {}
        for key, value in payload.items():
            key_lower = str(key).lower()
            if any(fragment in key_lower for fragment in _SENSITIVE_KEY_FRAGMENTS):
                sanitized[str(key)] = "[REDACTED]"
            else:
                sanitized[str(key)] = redact_sensitive_fields(value)
        return sanitized
    if isinstance(payload, list):
        return [redact_sensitive_fields(item) for item in payload]
    return payload


class StructuredJSONFormatter(logging.Formatter):
    """Formats log records as deterministic single-line JSON objects."""

    def format(self, record: logging.LogRecord) -> str:
        context = getattr(record, "context", None)
        safe_context = redact_sensitive_fields(context) if isinstance(context, dict) else {}

        log_entry: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "context": safe_context,
        }
        if record.exc_info:
            log_entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(log_entry, default=str, sort_keys=True)


class StructuredTextFormatter(logging.Formatter):
    """Human-readable structured formatter for local development."""

    def format(self, record: logging.LogRecord) -> str:
        ts = datetime.fromtimestamp(record.created, tz=UTC).isoformat()
        context = getattr(record, "context", None)
        safe_context = redact_sensitive_fields(context) if isinstance(context, dict) else {}
        ctx_suffix = f" | context={json.dumps(safe_context, default=str, sort_keys=True)}" if safe_context else ""
        return f"{ts} [{record.levelname}] {record.name}: {record.getMessage()}{ctx_suffix}"


def configure_logging(config: GhostConfig, stream: TextIO | None = None) -> logging.Logger:
    """Configure the root 'ghost_ai' logger according to GhostConfig."""
    logger = logging.getLogger("ghost_ai")
    logger.setLevel(config.log_level.value)
    logger.propagate = False

    for handler in list(logger.handlers):
        logger.removeHandler(handler)

    handler = logging.StreamHandler(stream or sys.stdout)
    if config.log_format == LogFormat.JSON:
        handler.setFormatter(StructuredJSONFormatter())
    else:
        handler.setFormatter(StructuredTextFormatter())

    logger.addHandler(handler)
    return logger


def get_logger(name: str) -> logging.Logger:
    """Return a namespaced logger under 'ghost_ai'."""
    if name.startswith("ghost_ai"):
        return logging.getLogger(name)
    return logging.getLogger(f"ghost_ai.{name}")
