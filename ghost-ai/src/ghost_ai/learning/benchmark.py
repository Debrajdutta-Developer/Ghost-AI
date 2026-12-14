"""Small reproducible benchmark report for candidate student models."""
from __future__ import annotations
import json
from pathlib import Path
from typing import Sequence
from ghost_ai.learning.model import DatasetRecord, TinyTextClassifier, evaluate

MINIMUM_ACCURACY = 0.80

def benchmark_classifier(model: TinyTextClassifier, validation_records: Sequence[DatasetRecord],
                          test_records: Sequence[DatasetRecord]) -> dict[str, object]:
    validation, test = evaluate(model, validation_records), evaluate(model, test_records)
    passed = validation.accuracy >= MINIMUM_ACCURACY and test.accuracy >= MINIMUM_ACCURACY
    return {"format_version": 1, "model": "tiny-naive-bayes-student",
        "validation_accuracy": round(validation.accuracy, 4),
        "test_accuracy": round(test.accuracy, 4), "minimum_accuracy": MINIMUM_ACCURACY,
        "benchmark_status": "passed" if passed else "failed",
        "release_status": "candidate_only", "human_release_required": True}

def write_benchmark_report(report: dict[str, object], output_path: str | Path) -> None:
    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
