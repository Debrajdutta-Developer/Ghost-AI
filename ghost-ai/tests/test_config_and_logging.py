"""Tests for environment configuration loading and structured logging."""

from __future__ import annotations

import io
import json

import pytest

from ghost_ai.core import (
    ConfigurationError,
    Environment,
    LogFormat,
    LogLevel,
    SandboxMode,
    configure_logging,
    get_logger,
    load_config,
)


def test_load_config_from_environment_mapping() -> None:
    cfg = load_config(
        {
            "GHOST_ENV": "staging",
            "GHOST_LOG_LEVEL": "debug",
            "GHOST_LOG_FORMAT": "json",
            "GHOST_SANDBOX_MODE": "strict",
            "GHOST_MIN_REPLICATIONS_FOR_DISCOVERY": "3",
            "GHOST_REQUIRE_HUMAN_APPROVAL": "true",
        }
    )

    assert cfg.environment == Environment.STAGING
    assert cfg.log_level == LogLevel.DEBUG
    assert cfg.log_format == LogFormat.JSON
    assert cfg.sandbox_mode == SandboxMode.STRICT
    assert cfg.min_replications_for_discovery == 3
    assert cfg.require_human_approval is True


def test_load_config_rejects_invalid_integer_or_boolean() -> None:
    with pytest.raises(ConfigurationError):
        load_config({"GHOST_MIN_REPLICATIONS_FOR_DISCOVERY": "three"})

    with pytest.raises(ConfigurationError):
        load_config({"GHOST_REQUIRE_HUMAN_APPROVAL": "maybe"})


def test_structured_json_logging_emits_valid_json_and_redacts_secrets() -> None:
    stream = io.StringIO()
    cfg = load_config({"GHOST_LOG_LEVEL": "INFO", "GHOST_LOG_FORMAT": "json"})
    configure_logging(cfg, stream=stream)

    logger = get_logger("tests.logging")
    logger.info(
        "Recorded experiment metadata",
        extra={
            "context": {
                "task_id": "task-123",
                "api_key": "should-never-appear",
                "nested": {"access_token": "secret-token", "status": "ok"},
            }
        },
    )

    output = stream.getvalue().strip()
    parsed = json.loads(output)
    assert parsed["level"] == "INFO"
    assert parsed["logger"] == "ghost_ai.tests.logging"
    assert parsed["context"]["task_id"] == "task-123"
    assert parsed["context"]["api_key"] == "[REDACTED]"
    assert parsed["context"]["nested"]["access_token"] == "[REDACTED]"
    assert parsed["context"]["nested"]["status"] == "ok"
