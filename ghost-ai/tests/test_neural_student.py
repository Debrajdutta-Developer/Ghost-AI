from pathlib import Path

from ghost_ai.learning.model import DatasetRecord
from ghost_ai.learning.neural_student import TinyNeuralStudent, load_neural_model, save_neural_model


def records() -> list[DatasetRecord]:
    return [
        DatasetRecord("t1", "teach algebra equations", "tutoring", "synthetic", "CC0", True, True, True, True, "train"),
        DatasetRecord("t2", "explain fractions and geometry", "tutoring", "synthetic", "CC0", True, True, True, True, "train"),
        DatasetRecord("r1", "investigate evidence and sources", "research", "synthetic", "CC0", True, True, True, True, "train"),
        DatasetRecord("r2", "compare scientific findings", "research", "synthetic", "CC0", True, True, True, True, "train"),
        DatasetRecord("c1", "write python function and debug code", "coding", "synthetic", "CC0", True, True, True, True, "train"),
        DatasetRecord("c2", "refactor javascript api code", "coding", "synthetic", "CC0", True, True, True, True, "train"),
    ]


def eval_records() -> list[DatasetRecord]:
    return [
        DatasetRecord("v1", "solve an equation", "tutoring", "synthetic", "CC0", True, True, True, True, "validation"),
        DatasetRecord("v2", "analyze research evidence", "research", "synthetic", "CC0", True, True, True, True, "validation"),
        DatasetRecord("v3", "debug a python program", "coding", "synthetic", "CC0", True, True, True, True, "validation"),
    ]


def test_neural_student_trains_and_evaluates() -> None:
    model = TinyNeuralStudent(feature_count=64, hidden_size=12, epochs=60).fit(records())
    result = model.evaluate(eval_records())
    assert result.total == 3
    assert 0.0 <= result.accuracy <= 1.0
    assert model.predict("debug python code") == "coding"


def test_neural_artifact_round_trip(tmp_path: Path) -> None:
    model = TinyNeuralStudent(feature_count=32, hidden_size=8, epochs=10).fit(records())
    path = tmp_path / "neural.json"
    save_neural_model(model, path)
    loaded = load_neural_model(path)
    assert loaded.predict("teach fractions") == model.predict("teach fractions")
    assert loaded.predict("teach fractions") in {"tutoring", "research", "coding"}
