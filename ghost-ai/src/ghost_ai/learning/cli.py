"""Command-line entry point for the local student-model prototype."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from ghost_ai.learning.model import (
    TinyTextClassifier,
    curate_records,
    evaluate,
    load_records,
    save_model,
)


def train_command(dataset_path: str, output_path: str) -> int:
    records = load_records(dataset_path)
    train_records = curate_records(records, "train")
    validation_records = curate_records(records, "validation")
    test_records = curate_records(records, "test")

    model = TinyTextClassifier().fit(train_records)
    validation = evaluate(model, validation_records)
    test = evaluate(model, test_records)
    save_model(model, output_path)

    report = {
        "model": "tiny-naive-bayes-student",
        "training_records": len(train_records),
        "validation": {
            "total": validation.total,
            "correct": validation.correct,
            "accuracy": round(validation.accuracy, 4),
        },
        "test": {
            "total": test.total,
            "correct": test.correct,
            "accuracy": round(test.accuracy, 4),
        },
        "artifact": str(Path(output_path)),
        "release_status": "candidate_only",
        "note": "This prototype classifies task categories; it is not a generative assistant.",
    }
    print(json.dumps(report, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Train the local GHOST AI student prototype")
    subparsers = parser.add_subparsers(dest="command", required=True)
    train_parser = subparsers.add_parser("train", help="Train and evaluate a local model")
    train_parser.add_argument("--dataset", required=True, help="Path to approved JSONL dataset")
    train_parser.add_argument("--output", required=True, help="Path for candidate model JSON")
    args = parser.parse_args()

    if args.command == "train":
        return train_command(args.dataset, args.output)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
