"""Dependency-free small neural student-model experiment.

This is intentionally tiny: hashed bag-of-words -> hidden layer -> softmax.
It is a training experiment, not a generative language model.
"""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
import math
from pathlib import Path
from typing import Sequence

from ghost_ai.learning.model import DatasetRecord, tokenize


@dataclass(frozen=True)
class NeuralEvaluation:
    total: int
    correct: int
    accuracy: float


class TinyNeuralStudent:
    FORMAT_VERSION = 1

    def __init__(
        self,
        *,
        feature_count: int = 256,
        hidden_size: int = 32,
        learning_rate: float = 0.05,
        epochs: int = 80,
    ) -> None:
        if feature_count < 8 or hidden_size < 2 or learning_rate <= 0 or epochs < 1:
            raise ValueError("Invalid neural model configuration")
        self.feature_count = feature_count
        self.hidden_size = hidden_size
        self.learning_rate = learning_rate
        self.epochs = epochs
        self.labels: list[str] = []
        self.w1: list[list[float]] = []
        self.b1: list[float] = []
        self.w2: list[list[float]] = []
        self.b2: list[float] = []

    def _features(self, text: str) -> list[float]:
        vector = [0.0] * self.feature_count
        tokens = tokenize(text)
        if not tokens:
            raise ValueError("Input contains no usable tokens")
        for token in tokens:
            digest = hashlib.sha256(token.encode("utf-8")).digest()
            index = int.from_bytes(digest[:4], "big") % self.feature_count
            vector[index] += 1.0
        scale = max(1.0, sum(vector))
        return [value / scale for value in vector]

    @staticmethod
    def _softmax(values: Sequence[float]) -> list[float]:
        maximum = max(values)
        exps = [math.exp(value - maximum) for value in values]
        total = sum(exps)
        return [value / total for value in exps]

    def _forward(self, x: Sequence[float]) -> tuple[list[float], list[float]]:
        hidden = []
        for row, bias in zip(self.w1, self.b1):
            hidden.append(max(0.0, sum(weight * value for weight, value in zip(row, x)) + bias))
        logits = [
            sum(weight * value for weight, value in zip(row, hidden)) + bias
            for row, bias in zip(self.w2, self.b2)
        ]
        return hidden, self._softmax(logits)

    def fit(self, records: Sequence[DatasetRecord]) -> "TinyNeuralStudent":
        if not records:
            raise ValueError("No approved training records supplied")
        if any(record.split != "train" for record in records):
            raise ValueError("Training accepts train-split records only")

        self.labels = sorted({record.label for record in records})
        if len(self.labels) < 2:
            raise ValueError("Neural training requires at least two labels")

        # Deterministic small initialization, avoiding a random dependency.
        self.w1 = [
            [(((i * 31 + j * 17) % 101) - 50) / 5000.0 for j in range(self.feature_count)]
            for i in range(self.hidden_size)
        ]
        self.b1 = [0.0] * self.hidden_size
        self.w2 = [
            [(((i * 13 + j * 29) % 97) - 48) / 5000.0 for j in range(self.hidden_size)]
            for i in range(len(self.labels))
        ]
        self.b2 = [0.0] * len(self.labels)

        label_index = {label: index for index, label in enumerate(self.labels)}
        samples = [(self._features(record.text), label_index[record.label]) for record in records]

        for _ in range(self.epochs):
            for x, target in samples:
                hidden, probabilities = self._forward(x)

                d_logits = probabilities[:]
                d_logits[target] -= 1.0

                old_w2 = [row[:] for row in self.w2]
                for output_index, gradient in enumerate(d_logits):
                    for hidden_index in range(self.hidden_size):
                        self.w2[output_index][hidden_index] -= (
                            self.learning_rate * gradient * hidden[hidden_index]
                        )
                    self.b2[output_index] -= self.learning_rate * gradient

                d_hidden = [0.0] * self.hidden_size
                for hidden_index in range(self.hidden_size):
                    d_hidden[hidden_index] = sum(
                        d_logits[output_index] * old_w2[output_index][hidden_index]
                        for output_index in range(len(self.labels))
                    )
                    if hidden[hidden_index] <= 0:
                        d_hidden[hidden_index] = 0.0

                for hidden_index, gradient in enumerate(d_hidden):
                    for feature_index in range(self.feature_count):
                        self.w1[hidden_index][feature_index] -= (
                            self.learning_rate * gradient * x[feature_index]
                        )
                    self.b1[hidden_index] -= self.learning_rate * gradient
        return self

    def predict(self, text: str) -> str:
        if not self.labels:
            raise RuntimeError("Model has not been trained")
        _, probabilities = self._forward(self._features(text))
        return self.labels[max(range(len(probabilities)), key=probabilities.__getitem__)]

    def evaluate(self, records: Sequence[DatasetRecord]) -> NeuralEvaluation:
        if not records:
            raise ValueError("Evaluation requires at least one record")
        if any(record.split not in {"validation", "test"} for record in records):
            raise ValueError("Evaluation accepts validation/test records only")
        correct = sum(self.predict(record.text) == record.label for record in records)
        return NeuralEvaluation(len(records), correct, correct / len(records))

    def to_dict(self) -> dict[str, object]:
        if not self.labels:
            raise RuntimeError("Cannot serialize an untrained model")
        return {
            "format_version": self.FORMAT_VERSION,
            "algorithm": "hashed-bow-relu-softmax",
            "feature_count": self.feature_count,
            "hidden_size": self.hidden_size,
            "learning_rate": self.learning_rate,
            "epochs": self.epochs,
            "labels": self.labels,
            "w1": self.w1,
            "b1": self.b1,
            "w2": self.w2,
            "b2": self.b2,
        }

    @classmethod
    def from_dict(cls, value: dict[str, object]) -> "TinyNeuralStudent":
        if value.get("format_version") != cls.FORMAT_VERSION:
            raise ValueError("Unsupported neural model format")
        if value.get("algorithm") != "hashed-bow-relu-softmax":
            raise ValueError("Unsupported neural model algorithm")
        model = cls(
            feature_count=int(value["feature_count"]),
            hidden_size=int(value["hidden_size"]),
            learning_rate=float(value["learning_rate"]),
            epochs=int(value["epochs"]),
        )
        model.labels = list(value["labels"])  # type: ignore[arg-type]
        model.w1 = [list(row) for row in value["w1"]]  # type: ignore[arg-type]
        model.b1 = list(value["b1"])  # type: ignore[arg-type]
        model.w2 = [list(row) for row in value["w2"]]  # type: ignore[arg-type]
        model.b2 = list(value["b2"])  # type: ignore[arg-type]
        return model


def save_neural_model(model: TinyNeuralStudent, path: str | Path) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        json.dumps(model.to_dict(), indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def load_neural_model(path: str | Path) -> TinyNeuralStudent:
    value = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Neural model artifact must be a JSON object")
    return TinyNeuralStudent.from_dict(value)
