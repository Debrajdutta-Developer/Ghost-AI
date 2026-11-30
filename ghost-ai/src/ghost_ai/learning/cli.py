"""Command-line entry point for the local student-model prototype."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from ghost_ai.learning.manifest import build_manifest
from ghost_ai.learning.neural_student import TinyNeuralStudent, save_neural_model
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


def train_neural_command(dataset_path: str, output_path: str) -> int:
    records = load_records(dataset_path)
    train_records = curate_records(records, "train")
    validation_records = curate_records(records, "validation")
    test_records = curate_records(records, "test")

    model = TinyNeuralStudent().fit(train_records)
    validation = model.evaluate(validation_records)
    test = model.evaluate(test_records)
    save_neural_model(model, output_path)

    report = {
        "model": "tiny-neural-student",
        "algorithm": "hashed-bow-relu-softmax",
        "training_records": len(train_records),
        "validation_accuracy": round(validation.accuracy, 4),
        "test_accuracy": round(test.accuracy, 4),
        "artifact": str(Path(output_path)),
        "release_status": "candidate_only",
        "note": "Small classification experiment only; not a generative language model.",
    }
    print(json.dumps(report, indent=2))
    return 0


def manifest_command(dataset_path: str, output_path: str) -> int:
    report = build_manifest(dataset_path, output_path)
    print(json.dumps(report, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Train the local GHOST AI student prototype")
    subparsers = parser.add_subparsers(dest="command", required=True)
    train_parser = subparsers.add_parser("train", help="Train and evaluate a local model")
    train_parser.add_argument("--dataset", required=True, help="Path to approved JSONL dataset")
    train_parser.add_argument("--output", required=True, help="Path for candidate model JSON")
    neural_parser = subparsers.add_parser("train-neural", help="Train the small neural student experiment")
    neural_parser.add_argument("--dataset", required=True, help="Path to approved JSONL dataset")
    neural_parser.add_argument("--output", required=True, help="Path for candidate neural model JSON")
    manifest_parser = subparsers.add_parser("manifest", help="Create a curated dataset manifest")
    manifest_parser.add_argument("--dataset", required=True, help="Path to approved JSONL dataset")
    manifest_parser.add_argument("--output", required=True, help="Path for manifest JSON")
    args = parser.parse_args()

    if args.command == "train":
        return train_command(args.dataset, args.output)
    if args.command == "train-neural":
        return train_neural_command(args.dataset, args.output)
    if args.command == "manifest":
        return manifest_command(args.dataset, args.output)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
