"""Local, permission-aware learning prototype for GHOST AI."""

from ghost_ai.learning.model import (
    DatasetRecord,
    EvaluationResult,
    TinyTextClassifier,
    curate_records,
    evaluate,
    load_records,
    save_model,
)

__all__ = [
    "DatasetRecord",
    "EvaluationResult",
    "TinyTextClassifier",
    "curate_records",
    "evaluate",
    "load_records",
    "save_model",
]
