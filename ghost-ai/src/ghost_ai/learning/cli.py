"""Command-line entry point for the local student-model prototype."""

from __future__ import annotations

import argparse
import hashlib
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
from ghost_ai.learning.review import export_review_queue
from ghost_ai.learning.export import export_approved_records
from ghost_ai.learning.teacher import load_candidates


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



def train_gpt_command(
    corpus_path: str, output_path: str, steps: int,
    validation_corpus_path: str | None = None, test_corpus_path: str | None = None,
) -> int:
    # Keep PyTorch optional for users of the non-generative learning tools.
    from ghost_ai.learning.tiny_gpt import (
        BytePairTokenizer, GPTConfig, save_gpt_checkpoint, train_gpt,
    )

    import torch

    raw_corpus = Path(corpus_path).read_text(encoding="utf-8")
    # Fit tokenizer merges on the training prefix only; held-out text must not
    # influence vocabulary construction.
    tokenizer_training_text = raw_corpus[:int(len(raw_corpus) * 0.8)]
    tokenizer = BytePairTokenizer.train(tokenizer_training_text, vocab_size=320)
    corpus = torch.tensor(tokenizer.encode(raw_corpus), dtype=torch.long)
    validation_tokens = (
        torch.tensor(tokenizer.encode(Path(validation_corpus_path).read_text(encoding="utf-8")), dtype=torch.long)
        if validation_corpus_path else None
    )
    test_tokens = (
        torch.tensor(tokenizer.encode(Path(test_corpus_path).read_text(encoding="utf-8")), dtype=torch.long)
        if test_corpus_path else None
    )
    if bool(validation_corpus_path) != bool(test_corpus_path):
        raise ValueError("Provide both --validation-corpus and --test-corpus, or neither")
    config = GPTConfig(vocab_size=tokenizer.vocab_size)
    model, metrics = train_gpt(
        corpus, config=config, steps=steps, tokenizer=tokenizer,
        validation_corpus=validation_tokens, test_corpus=test_tokens,
    )
    save_gpt_checkpoint(model, output_path, metadata={
        "model_id": "ghost-tiny-gpt",
        "training_steps": steps,
        "seed": 7,
        "corpus_sha256": hashlib.sha256(Path(corpus_path).read_bytes()).hexdigest(),
    })
    artifact = Path(output_path)
    manifest = {
        "format_version": 1,
        "model_id": "ghost-tiny-gpt",
        "version": "0.2.0",
        "architecture": {
            "type": "decoder-only-transformer",
            "tokenizer": tokenizer.tokenizer_type,
            "vocab_size": tokenizer.vocab_size,
            "bpe_merge_count": len(tokenizer.merges),
            "byte_baseline_vocab_size": 256,
            "context_length": config.context_length,
            "d_model": config.d_model,
            "attention_heads": config.n_heads,
            "layers": config.n_layers,
            "parameters": sum(parameter.numel() for parameter in model.parameters()),
        },
        "training": {
            "corpus": Path(corpus_path).name,
            "corpus_sha256": hashlib.sha256(Path(corpus_path).read_bytes()).hexdigest(),
            "validation_corpus_sha256": hashlib.sha256(Path(validation_corpus_path).read_bytes()).hexdigest() if validation_corpus_path else None,
            "test_corpus_sha256": hashlib.sha256(Path(test_corpus_path).read_bytes()).hexdigest() if test_corpus_path else None,
            **metrics,
        },
        "artifact": artifact.name,
        "artifact_sha256": hashlib.sha256(artifact.read_bytes()).hexdigest(),
        "release_status": "candidate_only",
        "human_release_required": True,
        "limitations": [
            "Small BPE language-model experiment with UTF-8 byte fallback, not a capable general assistant.",
            "Small authored demonstration corpora only; limited vocabulary and knowledge.",
            "Independent evaluation corpora are required before interpreting metrics as source-level generalization.",
            "BPE merges are learned from this small corpus and do not establish language competence.",
            "No production integration or automatic release.",
        ],
    }
    manifest_path = Path(str(artifact) + ".manifest.json")
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({
        "model": "ghost-tiny-gpt",
        "artifact": str(artifact),
        "manifest": str(manifest_path),
        "parameters": manifest["architecture"]["parameters"],
        "training_loss": round(metrics["training_loss"], 4),
        "validation_loss": round(metrics["validation_loss"], 4),
        "test_loss": round(metrics["test_loss"], 4),
        "release_status": "candidate_only",
    }, indent=2))
    return 0



def generate_gpt_command(
    checkpoint_path: str, prompt: str, max_new_tokens: int,
    temperature: float, top_k: int, seed: int,
) -> int:
    # Keep PyTorch optional unless this command is selected.
    from ghost_ai.learning.tiny_gpt import load_gpt_checkpoint

    model = load_gpt_checkpoint(checkpoint_path)
    print(model.generate(
        prompt,
        max_new_tokens=max_new_tokens,
        temperature=temperature,
        top_k=top_k,
        seed=seed,
    ))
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
    neural_manifest_path = root / "neural-student-manifest.json"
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
    neural_manifest = {
        "format_version": 1,
        "model_id": "ghost-neural-student",
        "version": "0.1.0",
        "algorithm": "hashed-bow-relu-softmax",
        "architecture": {
            "feature_count": neural.feature_count,
            "hidden_size": neural.hidden_size,
            "labels": neural.labels,
            "epochs": neural.epochs,
            "learning_rate": neural.learning_rate,
        },
        "dataset_manifest_sha256": manifest["manifest_sha256"],
        "dataset_split_counts": {
            "train": len(train_records),
            "validation": len(validation_records),
            "test": len(test_records),
        },
        "artifact": neural_path.name,
        "artifact_sha256": hashlib.sha256(neural_path.read_bytes()).hexdigest(),
        "validation": {
            "total": neural_validation.total,
            "correct": neural_validation.correct,
            "accuracy": round(neural_validation.accuracy, 6),
        },
        "test": {
            "total": neural_test.total,
            "correct": neural_test.correct,
            "accuracy": round(neural_test.accuracy, 6),
        },
        "release_status": "candidate_only",
        "human_release_required": True,
        "limitations": [
            "Small text classifier, not a generative language model.",
            "Synthetic demonstration dataset; not evidence of general language capability.",
            "No production promotion or runtime integration.",
        ],
    }
    neural_manifest_path.write_text(
        json.dumps(neural_manifest, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )

    report = {
        "pipeline": "local-student-candidate",
        "dataset_manifest": str(manifest_path),
        "dataset_manifest_sha256": manifest["manifest_sha256"],
        "student_artifact": str(model_path),
        "student_artifact_sha256": candidate.artifact_sha256,
        "benchmark_report": str(benchmark_path),
        "registry_record": str(registry_path),
        "neural_student_artifact": str(neural_path),
        "neural_student_manifest": str(neural_manifest_path),
        "neural_student_sha256": neural_manifest["artifact_sha256"],
        "neural_validation_accuracy": round(neural_validation.accuracy, 4),
        "neural_test_accuracy": round(neural_test.accuracy, 4),
        "release_status": "candidate_only",
        "human_release_required": True,
    }
    print(json.dumps(report, indent=2))
    return 0


def teacher_review_command(input_path: str, output_path: str) -> int:
    candidates = load_candidates(input_path)
    report = export_review_queue(candidates, output_path)
    print(json.dumps({
        "candidate_count": len(candidates),
        "pending_count": sum(item["status"] == "pending" for item in report["decisions"]),
        "rejected_count": sum(item["status"] == "rejected" for item in report["decisions"]),
        "review_queue": str(Path(output_path)),
        "human_approval_required": True,
    }, indent=2))
    return 0


def teacher_export_command(input_path: str, output_path: str, label: str, split: str) -> int:
    candidates = load_candidates(input_path)
    count = export_approved_records(
        candidates,
        output_path=output_path,
        label=label,
        split=split,
    )
    print(json.dumps({
        "exported_records": count,
        "output": str(Path(output_path)),
        "split": split,
        "release_status": "dataset_candidate_only",
        "note": "Only explicitly approved, consented, rights-cleared, provenance-verified candidates are exported.",
    }, indent=2))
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

    gpt_parser = subparsers.add_parser("train-gpt", help="Train the tiny decoder-only Transformer language model")
    gpt_parser.add_argument("--corpus", required=True, help="Rights-cleared UTF-8 training text")
    gpt_parser.add_argument("--output", required=True, help="Candidate checkpoint path")
    gpt_parser.add_argument("--steps", type=int, default=120, help="Training steps (default: 120)")
    gpt_parser.add_argument("--validation-corpus", help="Independent held-out validation text; tokenizer is fitted on training text only")
    gpt_parser.add_argument("--test-corpus", help="Independent held-out test text; tokenizer is fitted on training text only")

    generate_parser = subparsers.add_parser("generate-gpt", help="Generate text from a saved GHOST Tiny GPT checkpoint")
    generate_parser.add_argument("--checkpoint", required=True, help="Trained candidate checkpoint")
    generate_parser.add_argument("--prompt", required=True, help="Text prompt")
    generate_parser.add_argument("--max-new-tokens", type=int, default=80)
    generate_parser.add_argument("--temperature", type=float, default=0.8)
    generate_parser.add_argument("--top-k", type=int, default=40)
    generate_parser.add_argument("--seed", type=int, default=7)

    manifest_parser = subparsers.add_parser("manifest", help="Create a curated dataset manifest")
    manifest_parser.add_argument("--dataset", required=True, help="Path to approved JSONL dataset")
    manifest_parser.add_argument("--output", required=True, help="Path for manifest JSON")

    pipeline_parser = subparsers.add_parser(
        "pipeline",
        help="Build, benchmark, and register a local candidate without production promotion",
    )
    pipeline_parser.add_argument("--dataset", required=True, help="Path to approved JSONL dataset")
    pipeline_parser.add_argument("--output-dir", required=True, help="Directory for pipeline artifacts")

    review_parser = subparsers.add_parser("teacher-review", help="Build a human review queue from teacher candidates")
    review_parser.add_argument("--input", required=True, help="Teacher candidate JSONL")
    review_parser.add_argument("--output", required=True, help="Review queue JSON")

    export_parser = subparsers.add_parser("teacher-export", help="Export only human-approved teacher candidates")
    export_parser.add_argument("--input", required=True, help="Teacher candidate JSONL with human_status fields")
    export_parser.add_argument("--output", required=True, help="Training dataset JSONL")
    export_parser.add_argument("--label", required=True, help="Training label assigned by a human")
    export_parser.add_argument("--split", choices=["train", "validation", "test"], default="train")

    args = parser.parse_args()

    if args.command == "train":
        return train_command(args.dataset, args.output)
    if args.command == "train-neural":
        return train_neural_command(args.dataset, args.output)
    if args.command == "train-gpt":
        return train_gpt_command(args.corpus, args.output, args.steps, args.validation_corpus, args.test_corpus)
    if args.command == "generate-gpt":
        return generate_gpt_command(
            args.checkpoint, args.prompt, args.max_new_tokens,
            args.temperature, args.top_k, args.seed,
        )
    if args.command == "manifest":
        return manifest_command(args.dataset, args.output)
    if args.command == "pipeline":
        return pipeline_command(args.dataset, args.output_dir)
    if args.command == "teacher-review":
        return teacher_review_command(args.input, args.output)
    if args.command == "teacher-export":
        return teacher_export_command(args.input, args.output, args.label, args.split)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
