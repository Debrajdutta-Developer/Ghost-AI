"""Reproducible federated-learning simulation for controlled research.

This is a protocol/optimization simulation only. Model updates are plaintext:
there is no secure aggregation, differential privacy, MPC, or privacy guarantee.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import json
import math
import random
from typing import Sequence

Point = tuple[tuple[float, float], int]


@dataclass(frozen=True)
class ExperimentConfig:
    seed: int = 41
    clients: int = 4
    samples_per_client: int = 80
    rounds: int = 20
    local_epochs: int = 2
    learning_rate: float = 0.15

    def validate(self) -> None:
        if self.clients < 2 or self.samples_per_client < 10:
            raise ValueError("At least two clients and ten samples per client are required")
        if self.rounds < 1 or self.local_epochs < 1 or self.learning_rate <= 0:
            raise ValueError("Invalid training configuration")


@dataclass(frozen=True)
class ExperimentResult:
    config: dict[str, int | float]
    centralized_accuracy: float
    federated_accuracy: float
    federated_rounds: int
    update_bytes: int
    raw_data_bytes_if_centralized: int
    data_stays_on_clients: bool
    cryptographic_privacy: bool
    release_status: str = "research_simulation_only"

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def _sigmoid(value: float) -> float:
    value = max(-30.0, min(30.0, value))
    return 1.0 / (1.0 + math.exp(-value))


def _predict(weights: Sequence[float], features: Sequence[float]) -> int:
    return int(_sigmoid(weights[0] + weights[1] * features[0] + weights[2] * features[1]) >= 0.5)


def _accuracy(weights: Sequence[float], points: Sequence[Point]) -> float:
    return sum(_predict(weights, x) == y for x, y in points) / len(points)


def _gradient(weights: Sequence[float], points: Sequence[Point]) -> list[float]:
    grad = [0.0, 0.0, 0.0]
    for (x1, x2), label in points:
        error = _sigmoid(weights[0] + weights[1] * x1 + weights[2] * x2) - label
        grad[0] += error
        grad[1] += error * x1
        grad[2] += error * x2
    scale = 1.0 / len(points)
    return [value * scale for value in grad]


def _step(weights: Sequence[float], points: Sequence[Point], rate: float) -> list[float]:
    gradient = _gradient(weights, points)
    return [weight - rate * delta for weight, delta in zip(weights, gradient)]


def _make_data(config: ExperimentConfig) -> tuple[list[list[Point]], list[Point]]:
    rng = random.Random(config.seed)
    shards: list[list[Point]] = [[] for _ in range(config.clients)]
    for client in range(config.clients):
        # Deliberately label-skewed shards model a non-IID institutional setting.
        dominant = client % 2
        dominant_count = int(config.samples_per_client * 0.8)
        labels = [dominant] * dominant_count + [1 - dominant] * (config.samples_per_client - dominant_count)
        rng.shuffle(labels)
        for label in labels:
            center = 1.0 if label else -1.0
            x1 = rng.gauss(center, 0.8)
            x2 = rng.gauss(center, 0.8)
            shards[client].append(((x1, x2), label))

    test: list[Point] = []
    for index in range(config.samples_per_client * 2):
        label = index % 2
        center = 1.0 if label else -1.0
        test.append(((rng.gauss(center, 0.8), rng.gauss(center, 0.8)), label))
    return shards, test


def run_federated_experiment(config: ExperimentConfig = ExperimentConfig()) -> ExperimentResult:
    config.validate()
    shards, test = _make_data(config)
    all_training = [point for shard in shards for point in shard]

    centralized = [0.0, 0.0, 0.0]
    for _ in range(config.rounds * config.local_epochs):
        centralized = _step(centralized, all_training, config.learning_rate)

    global_weights = [0.0, 0.0, 0.0]
    update_bytes = 0
    for _ in range(config.rounds):
        weighted_updates = [0.0, 0.0, 0.0]
        total_samples = sum(len(shard) for shard in shards)
        for shard in shards:
            local = global_weights[:]
            for _ in range(config.local_epochs):
                local = _step(local, shard, config.learning_rate)
            delta = [new - old for new, old in zip(local, global_weights)]
            for index, value in enumerate(delta):
                weighted_updates[index] += value * len(shard) / total_samples
            # Count the actual UTF-8 JSON representation of one plaintext update.
            update_bytes += len(json.dumps({"delta": delta, "samples": len(shard)}, separators=(",", ":")).encode("utf-8"))
        global_weights = [old + delta for old, delta in zip(global_weights, weighted_updates)]

    # Approximate raw-data baseline uses the same JSON feature/label representation.
    raw_data_bytes = len(json.dumps(all_training, separators=(",", ":")).encode("utf-8"))
    return ExperimentResult(
        config=asdict(config),
        centralized_accuracy=round(_accuracy(centralized, test), 4),
        federated_accuracy=round(_accuracy(global_weights, test), 4),
        federated_rounds=config.rounds,
        update_bytes=update_bytes,
        raw_data_bytes_if_centralized=raw_data_bytes,
        data_stays_on_clients=True,
        cryptographic_privacy=False,
    )
