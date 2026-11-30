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
from ghost_ai.learning.teacher_ingestion import (
    TeacherAnswerCandidate,
    approve_candidate,
    export_approved_record,
    find_duplicate,
    reject_candidate,
    validate_candidate,
)

__all__ = [
    "DatasetRecord",
    "EvaluationResult",
    "TinyTextClassifier",
    "curate_records",
    "evaluate",
    "load_records",
    "save_model",
    "TeacherAnswerCandidate",
    "approve_candidate",
    "export_approved_record",
    "find_duplicate",
    "reject_candidate",
    "validate_candidate",
]
