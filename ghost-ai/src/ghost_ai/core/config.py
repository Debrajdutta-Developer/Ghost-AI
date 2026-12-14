"""Environment-based configuration for GHOST AI."""

from __future__ import annotations

import os
from collections.abc import Mapping
from enum import StrEnum

from pydantic import Field, ValidationError, model_validator

from ghost_ai.core.exceptions import ConfigurationError
from ghost_ai.core.models import GhostBaseModel


class Environment(StrEnum):
    """Supported runtime environments."""

    DEVELOPMENT = "development"
    TESTING = "testing"
    STAGING = "staging"
    PRODUCTION = "production"


class LogLevel(StrEnum):
    """Supported logging levels."""

    DEBUG = "DEBUG"
    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"
    CRITICAL = "CRITICAL"


class LogFormat(StrEnum):
    """Supported log output formats."""

    JSON = "json"
    TEXT = "text"


class SandboxMode(StrEnum):
    """Execution sandbox enforcement levels."""

    STRICT = "strict"
    STANDARD = "standard"


class GhostConfig(GhostBaseModel):
    """Validated runtime configuration loaded exclusively from environment variables."""

    environment: Environment = Environment.DEVELOPMENT
    log_level: LogLevel = LogLevel.INFO
    log_format: LogFormat = LogFormat.JSON
    sandbox_mode: SandboxMode = SandboxMode.STRICT
    min_replications_for_discovery: int = Field(default=2, ge=1, le=100)
    require_human_approval: bool = True

    @model_validator(mode="after")
    def _enforce_production_safety(self) -> GhostConfig:
        if self.environment == Environment.PRODUCTION:
            if not self.require_human_approval:
                raise ValueError("Production environment requires require_human_approval=True.")
            if self.sandbox_mode != SandboxMode.STRICT:
                raise ValueError("Production environment requires sandbox_mode=STRICT.")
        return self


def _parse_bool(raw: str, var_name: str) -> bool:
    normalized = raw.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ConfigurationError(f"Invalid boolean value for {var_name}: {raw!r}")


def load_config(env: Mapping[str, str] | None = None) -> GhostConfig:
    """Load and validate GhostConfig from environment variables."""
    source = os.environ if env is None else env
    raw_values: dict[str, object] = {}

    if "GHOST_ENV" in source:
        raw_values["environment"] = source["GHOST_ENV"].strip().lower()
    if "GHOST_LOG_LEVEL" in source:
        raw_values["log_level"] = source["GHOST_LOG_LEVEL"].strip().upper()
    if "GHOST_LOG_FORMAT" in source:
        raw_values["log_format"] = source["GHOST_LOG_FORMAT"].strip().lower()
    if "GHOST_SANDBOX_MODE" in source:
        raw_values["sandbox_mode"] = source["GHOST_SANDBOX_MODE"].strip().lower()
    if "GHOST_MIN_REPLICATIONS_FOR_DISCOVERY" in source:
        raw_rep = source["GHOST_MIN_REPLICATIONS_FOR_DISCOVERY"].strip()
        try:
            raw_values["min_replications_for_discovery"] = int(raw_rep)
        except ValueError as exc:
            raise ConfigurationError(
                "GHOST_MIN_REPLICATIONS_FOR_DISCOVERY must be an integer."
            ) from exc
    if "GHOST_REQUIRE_HUMAN_APPROVAL" in source:
        raw_values["require_human_approval"] = _parse_bool(
            source["GHOST_REQUIRE_HUMAN_APPROVAL"],
            "GHOST_REQUIRE_HUMAN_APPROVAL",
        )

    try:
        return GhostConfig(**raw_values)
    except ValidationError as exc:
        raise ConfigurationError(f"Invalid GHOST AI configuration: {exc}") from exc
