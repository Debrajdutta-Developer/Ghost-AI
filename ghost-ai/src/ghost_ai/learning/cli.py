"""Command-line entry point for the local student-model prototype."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from ghost_ai.learning.benchmark import benchmark_classifier, write_benchmark_report
from ghost_ai.learning.manifest import build_manifest
from ghost_ai.learning.model import (
    TinyTextClassifier,
    curate_records,
    evaluate,
    load_records,
    save_model,
)
from ghost_ai.learning.neural_student import TinyNeuralStudent, save_neural_model
from ghost_ai.learning.registry import (
    dataset_version_from_manifest,
    model_candidate_from_artifact,
    to_dict,
    write_json,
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


def pipeline_command(dataset_path: str, output_dir: str) -> int:
    """Run the local candidate pipeline without any production promotion."""
    root = Path(output_dir)
    root.mkdir(parents=True, exist_ok=True)

    manifest_path = root / "dataset-manifest.json"
    model_path = root / "student-candidate.json"
    neural_path = root / "neural-student-candidate.json"
    benchmark_path = root / "benchmark-report.json"
    registry_path = root / "model-candidate.json"

    manifest = build_manifest(dataset_path, manifest_path)
    records = load_records(dataset_path)
    train_records = curate_records(records, "train")
    validation_records = curate_records(records, "validation")
    test_records = curate_records(records, "test")

    model = TinyTextClassifier().fit(train_records)
    save_model(model, model_path)

    benchmark = benchmark_classifier(model, validation_records, test_records)
    benchmark["dataset_manifest_sha256"] = manifest["manifest_sha256"]
    benchmark["artifact_sha256"] = model_candidate_from_artifact(
        model_id="ghost-student",
        version="0.1.0",
        artifact_path=model_path,
        dataset_id=str(manifest["dataset_id"]),
        dataset_version="1",
    ).artifact_sha256
    write_benchmark_report(benchmark, benchmark_path)

    dataset_version = dataset_version_from_manifest(
        dataset_id=str(manifest["dataset_id"]),
        version="1",
        manifest_path=manifest_path,
        record_count=sum(int(value) for value in manifest["counts"].values()),
        approved_by_human=all(record.human_approved for record in records),
        rights_cleared=all(record.rights_cleared for record in records),
    )
    candidate = model_candidate_from_artifact(
        model_id="ghost-student",
        version="0.1.0",
        artifact_path=model_path,
        dataset_id=dataset_version.dataset_id,
        dataset_version=dataset_version.version,
        benchmark_status=str(benchmark["benchmark_status"]),
        safety_status="pending",
    )
    write_json(
        registry_path,
        {
            "format_version": 1,
            "dataset_version": to_dict(dataset_version),
            "model_candidate": to_dict(candidate),
            "benchmark_report": str(benchmark_path),
            "release_status": "candidate_only",
            "human_release_required": True,
        },
    )

    # Keep the neural experiment in the same pipeline, but do not register it
    # as production-ready. Its artifact is still explicitly candidate-only.
    neural = TinyNeuralStudent().fit(train_records)
    neural_validation = neural.evaluate(validation_records)
    neural_test = neural.evaluate(test_records)
    save_neural_model(neural, neural_path)

    report = {
        "pipeline": "local-student-candidate",
        "dataset_manifest": str(manifest_path),
        "dataset_manifest_sha256": manifest["manifest_sha256"],
        "student_artifact": str(model_path),
        "student_artifact_sha256": candidate.artifact_sha256,
        "benchmark_report": str(benchmark_path),
        "registry_record": str(registry_path),
        "neural_student_artifact": str(neural_path),
        "neural_validation_accuracy": round(neural_validation.accuracy, 4),
        "neural_test_accuracy": round(neural_test.accuracy, 4),
        "release_status": "candidate_only",
        "human_release_required": True,
    }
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

    pipeline_parser = subparsers.add_parser(
        "pipeline",
        help="Build, benchmark, and register a local candidate without production promotion",
    )
    pipeline_parser.add_argument("--dataset", required=True, help="Path to approved JSONL dataset")
    pipeline_parser.add_argument("--output-dir", required=True, help="Directory for pipeline artifacts")

    args = parser.parse_args()

    if args.command == "train":
        return train_command(args.dataset, args.output)
    if args.command == "train-neural":
        return train_neural_command(args.dataset, args.output)
    if args.command == "manifest":
        return manifest_command(args.dataset, args.output)
    if args.command == "pipeline":
        return pipeline_command(args.dataset, args.output_dir)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
