"""A tiny, deterministic Naive Bayes student model.

This is an educational first training milestone, not a generative language model.
It uses only the Python standard library and never calls an external AI service.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass
import json
import math
from pathlib import Path
import re
from typing import Iterable, Sequence


_ALLOWED_SPLITS = {"train", "validation", "test"}
_TOKEN_RE = re.compile(r"[a-z0-9']+")


@dataclass(frozen=True)
class DatasetRecord:
    record_id: str
    text: str
    label: str
    source: str
    license_id: str
    consent_granted: bool
    rights_cleared: bool
    verified: bool
    human_approved: bool
    split: str

    @classmethod
    def from_dict(cls, value: dict[str, object]) -> "DatasetRecord":
        required = {
            "record_id", "text", "label", "source", "license_id",
            "consent_granted", "rights_cleared", "verified",
            "human_approved", "split",
        }
        missing = required.difference(value)
        if missing:
            raise ValueError(f"Dataset record missing fields: {', '.join(sorted(missing))}")
        record = cls(**{key: value[key] for key in required})  # type: ignore[arg-type]
        if not record.record_id.strip() or not record.text.strip() or not record.label.strip():
            raise ValueError("record_id, text, and label must be non-empty")
        if record.split not in _ALLOWED_SPLITS:
            raise ValueError(f"Unsupported dataset split: {record.split}")
        if not record.source.strip() or not record.license_id.strip():
            raise ValueError("Every record requires source and license provenance")
        return record


@dataclass(frozen=True)
class EvaluationResult:
    total: int
    correct: int
    accuracy: float
    per_label: dict[str, dict[str, int]]


def tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


def load_records(path: str | Path) -> list[DatasetRecord]:
    records: list[DatasetRecord] = []
    with Path(path).open("r", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, start=1):
            if not line.strip():
                continue
            try:
                value = json.loads(line)
                if not isinstance(value, dict):
                    raise ValueError("Each JSONL line must be an object")
                records.append(DatasetRecord.from_dict(value))
            except (json.JSONDecodeError, ValueError, TypeError) as exc:
                raise ValueError(f"Invalid dataset record at line {line_number}: {exc}") from exc
    return records


def curate_records(records: Iterable[DatasetRecord], split: str) -> list[DatasetRecord]:
    """Return only explicitly permitted, verified, human-approved records."""
    if split not in _ALLOWED_SPLITS:
        raise ValueError(f"Unsupported dataset split: {split}")
    selected: list[DatasetRecord] = []
    seen: set[str] = set()
    for record in records:
        if record.split != split:
            continue
        if record.record_id in seen:
            raise ValueError(f"Duplicate record_id: {record.record_id}")
        seen.add(record.record_id)
        if not (
            record.consent_granted
            and record.rights_cleared
            and record.verified
            and record.human_approved
        ):
            continue
        selected.append(record)
    return selected


class TinyTextClassifier:
    """Multinomial Naive Bayes text classifier with Laplace smoothing."""

    FORMAT_VERSION = 1

    def __init__(self) -> None:
        self.labels: list[str] = []
        self.vocabulary: list[str] = []
        self.class_counts: dict[str, int] = {}
        self.token_counts: dict[str, dict[str, int]] = {}
        self.total_tokens: dict[str, int] = {}

    def fit(self, records: Sequence[DatasetRecord]) -> "TinyTextClassifier":
        if not records:
            raise ValueError("No approved training records were supplied")
        if any(record.split != "train" for record in records):
            raise ValueError("Training accepts train-split records only")

        class_counts: Counter[str] = Counter()
        token_counts: dict[str, Counter[str]] = defaultdict(Counter)
        vocabulary: set[str] = set()

        for record in records:
            tokens = tokenize(record.text)
            if not tokens:
                raise ValueError(f"Record {record.record_id} contains no usable tokens")
            class_counts[record.label] += 1
            token_counts[record.label].update(tokens)
            vocabulary.update(tokens)

        self.labels = sorted(class_counts)
        self.vocabulary = sorted(vocabulary)
        self.class_counts = dict(class_counts)
        self.token_counts = {
            label: dict(token_counts[label]) for label in self.labels
        }
        self.total_tokens = {
            label: sum(token_counts[label].values()) for label in self.labels
        }
        return self

    def predict(self, text: str) -> str:
        if not self.labels or not self.vocabulary:
            raise RuntimeError("Model has not been trained")
        tokens = tokenize(text)
        if not tokens:
            raise ValueError("Input contains no usable tokens")

        total_examples = sum(self.class_counts.values())
        vocabulary_size = len(self.vocabulary)
        vocabulary = set(self.vocabulary)
        best_label = self.labels[0]
        best_score = float("-inf")

        for label in self.labels:
            score = math.log(self.class_counts[label] / total_examples)
            denominator = self.total_tokens[label] + vocabulary_size
            counts = self.token_counts[label]
            for token in tokens:
                if token in vocabulary:
                    score += math.log((counts.get(token, 0) + 1) / denominator)
            if score > best_score:
                best_score = score
                best_label = label
        return best_label

    def to_dict(self) -> dict[str, object]:
        if not self.labels:
            raise RuntimeError("Cannot serialize an untrained model")
        return {
            "format_version": self.FORMAT_VERSION,
            "algorithm": "multinomial-naive-bayes",
            "labels": self.labels,
            "vocabulary": self.vocabulary,
            "class_counts": self.class_counts,
            "token_counts": self.token_counts,
            "total_tokens": self.total_tokens,
        }

    @classmethod
    def from_dict(cls, value: dict[str, object]) -> "TinyTextClassifier":
        if value.get("format_version") != cls.FORMAT_VERSION:
            raise ValueError("Unsupported model format version")
        if value.get("algorithm") != "multinomial-naive-bayes":
            raise ValueError("Unsupported model algorithm")
        model = cls()
        model.labels = list(value["labels"])  # type: ignore[arg-type]
        model.vocabulary = list(value["vocabulary"])  # type: ignore[arg-type]
        model.class_counts = dict(value["class_counts"])  # type: ignore[arg-type]
        model.token_counts = {
            label: dict(counts)
            for label, counts in dict(value["token_counts"]).items()  # type: ignore[union-attr]
        }
        model.total_tokens = dict(value["total_tokens"])  # type: ignore[arg-type]
        if not model.labels or not model.vocabulary:
            raise ValueError("Model artifact is empty")
        return model


def evaluate(model: TinyTextClassifier, records: Sequence[DatasetRecord]) -> EvaluationResult:
    if not records:
        raise ValueError("Evaluation requires at least one record")
    if any(record.split not in {"validation", "test"} for record in records):
        raise ValueError("Evaluation accepts validation/test records only")
    per_label: dict[str, dict[str, int]] = {}
    correct = 0
    for record in records:
        predicted = model.predict(record.text)
        stats = per_label.setdefault(record.label, {"total": 0, "correct": 0})
        stats["total"] += 1
        if predicted == record.label:
            correct += 1
            stats["correct"] += 1
    return EvaluationResult(
        total=len(records),
        correct=correct,
        accuracy=correct / len(records),
        per_label=per_label,
    )


def save_model(model: TinyTextClassifier, path: str | Path) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        json.dumps(model.to_dict(), indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def load_model(path: str | Path) -> TinyTextClassifier:
    value = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Model artifact must be a JSON object")
    return TinyTextClassifier.from_dict(value)
