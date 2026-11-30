"""Tests for the permission-aware local student model."""

from __future__ import annotations

import json

import pytest

from ghost_ai.learning.model import (
    DatasetRecord,
    TinyTextClassifier,
    curate_records,
    evaluate,
    load_model,
    load_records,
    save_model,
)


def record(record_id: str, text: str, label: str, split: str = "train", **overrides: object) -> DatasetRecord:
    values: dict[str, object] = {
        "record_id": record_id,
        "text": text,
        "label": label,
        "source": "synthetic-test",
        "license_id": "CC0-1.0",
        "consent_granted": True,
        "rights_cleared": True,
        "verified": True,
        "human_approved": True,
        "split": split,
    }
    values.update(overrides)
    return DatasetRecord.from_dict(values)


def test_curator_excludes_unapproved_or_unlicensed_records() -> None:
    approved = record("a", "solve an algebra equation", "tutoring")
    no_consent = record("b", "solve an algebra problem", "tutoring", consent_granted=False)
    no_rights = record("c", "debug a Python program", "coding", rights_cleared=False)
    unverified = record("d", "review scientific evidence", "research", verified=False)
    not_reviewed = record("e", "write code", "coding", human_approved=False)

    selected = curate_records([approved, no_consent, no_rights, unverified, not_reviewed], "train")
    assert selected == [approved]


def test_duplicate_record_ids_are_rejected() -> None:
    item = record("duplicate", "teach algebra", "tutoring")
    with pytest.raises(ValueError, match="Duplicate"):
        curate_records([item, item], "train")


def test_model_trains_predicts_and_round_trips(tmp_path) -> None:
    training = [
        record("t1", "teach algebra fractions equation", "tutoring"),
        record("t2", "explain biology science lesson", "tutoring"),
        record("r1", "research papers evidence hypothesis", "research"),
        record("r2", "analyze scientific experiment evidence", "research"),
        record("c1", "debug Python code function", "coding"),
        record("c2", "write TypeScript software function", "coding"),
    ]
    model = TinyTextClassifier().fit(training)
    assert model.predict("teach me algebra") == "tutoring"
    assert model.predict("review scientific papers") == "research"
    assert model.predict("debug Python code") == "coding"

    artifact = tmp_path / "student.json"
    save_model(model, artifact)
    restored = load_model(artifact)
    assert restored.predict("write a Python function") == "coding"


def test_training_rejects_validation_records() -> None:
    with pytest.raises(ValueError, match="train-split"):
        TinyTextClassifier().fit([record("v1", "teach fractions", "tutoring", "validation")])


def test_evaluation_uses_only_held_out_splits() -> None:
    training = [
        record("t1", "teach algebra fractions", "tutoring"),
        record("r1", "research papers evidence", "research"),
        record("c1", "debug Python code", "coding"),
    ]
    held_out = [
        record("v1", "teach fractions", "tutoring", "test"),
        record("v2", "review research evidence", "research", "test"),
        record("v3", "debug code Python", "coding", "test"),
    ]
    result = evaluate(TinyTextClassifier().fit(training), held_out)
    assert result.total == 3
    assert result.correct == 3
    assert result.accuracy == 1.0


def test_dataset_loader_reports_bad_line_with_location(tmp_path) -> None:
    path = tmp_path / "bad.jsonl"
    path.write_text('{"record_id":"broken"}\n', encoding="utf-8")
    with pytest.raises(ValueError, match="line 1"):
        load_records(path)
