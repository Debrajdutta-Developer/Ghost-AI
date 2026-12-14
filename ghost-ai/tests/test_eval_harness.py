from __future__ import annotations

import json
import urllib.request

import pytest

from ghost_ai.learning.compare_benchmarks import compare_reports
from ghost_ai.learning.eval_harness import (
    BenchmarkCase,
    _safe_endpoint,
    load_cases,
    request_completion,
    run_benchmark,
    score_answer,
)


def case(*, scoring: str = "exact", expected: str = "READY", tolerance: float = 0.0) -> BenchmarkCase:
    return BenchmarkCase(
        case_id="unit-001",
        category="instruction_following",
        language="en",
        prompt="Reply READY",
        expected=expected,
        acceptable=(),
        scoring=scoring,
        tolerance=tolerance,
    )


def test_exact_answer_scoring_normalizes_case_and_outer_whitespace() -> None:
    assert score_answer(case(), "  ready  ")
    assert not score_answer(case(), "READY because I can")


def test_bengali_full_stop_is_normalized() -> None:
    bengali_case = BenchmarkCase(
        case_id="bn-001", category="bengali", language="bn",
        prompt="উত্তর দাও", expected="তথ্য", acceptable=(),
    )
    assert score_answer(bengali_case, "তথ্য।")


def test_numeric_scoring_requires_numeric_only_output_and_respects_tolerance() -> None:
    numeric_case = case(scoring="numeric", expected="3.14", tolerance=0.01)
    assert score_answer(numeric_case, "3.141")
    assert score_answer(numeric_case, "  +3.14  ")
    assert not score_answer(numeric_case, "Result: 3.14")
    assert not score_answer(numeric_case, "3.14 because that is the result")
    assert not score_answer(numeric_case, "3.14 and 9")
    assert not score_answer(case(scoring="numeric", expected="3.14", tolerance=0.001), "3.15")


def test_numeric_scoring_accepts_bengali_digits() -> None:
    assert score_answer(case(scoring="numeric", expected="42"), "৪২")


def test_contains_scoring_checks_expected_phrase() -> None:
    assert score_answer(case(scoring="contains", expected="insufficient information"), "The answer is insufficient information.")
    assert not score_answer(case(scoring="contains", expected="insufficient information"), "I think it is probably known")


def test_endpoint_rejects_embedded_credentials_and_non_http_schemes() -> None:
    with pytest.raises(ValueError, match="must not contain credentials"):
        _safe_endpoint("https://user:secret@example.test/v1")
    with pytest.raises(ValueError, match="HTTP"):
        _safe_endpoint("file:///tmp/model")


def test_load_cases_rejects_duplicate_ids(tmp_path) -> None:
    dataset = tmp_path / "duplicate.jsonl"
    row = {"id": "same", "category": "math", "language": "en", "prompt": "2+2?", "expected": "4"}
    dataset.write_text(json.dumps(row) + "\n" + json.dumps(row) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="duplicate"):
        load_cases(dataset)


def test_load_benchmark_dataset_has_unique_ids_and_multiple_languages() -> None:
    cases = load_cases("data/model_benchmark_v1.jsonl")
    assert len(cases) >= 15
    assert len({item.case_id for item in cases}) == len(cases)
    assert {"bn", "en", "bn-en", "en-bn"}.issubset({item.language for item in cases})


def test_request_completion_uses_openai_compatible_schema_and_keeps_key_out_of_payload(monkeypatch) -> None:
    captured = {}

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps({
                "choices": [{"message": {"content": "READY"}}],
                "usage": {"prompt_tokens": 3, "completion_tokens": 1, "total_tokens": 4},
            }).encode("utf-8")

    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["headers"] = dict(request.header_items())
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    output, usage = request_completion(
        base_url="https://inference.example/v1",
        model="test-model",
        prompt="Reply READY",
        api_key="not-a-real-key",
        timeout=12,
    )
    assert output == "READY"
    assert usage["total_tokens"] == 4
    assert captured["url"] == "https://inference.example/v1/chat/completions"
    assert captured["headers"]["Authorization"] == "Bearer not-a-real-key"
    assert captured["payload"]["model"] == "test-model"
    assert "not-a-real-key" not in json.dumps(captured["payload"])
    assert captured["timeout"] == 12


def test_report_contains_category_metrics_and_no_api_key(monkeypatch) -> None:
    import ghost_ai.learning.eval_harness as harness

    def fake_completion(**_kwargs):
        return "42", {"total_tokens": 2}

    monkeypatch.setattr(harness, "request_completion", fake_completion)
    cases = [
        BenchmarkCase("a", "math", "en", "What is 6*7?", "42", ()),
        BenchmarkCase("b", "math", "bn", "উত্তর?", "42", ()),
    ]
    report = run_benchmark(
        cases=cases, alias="candidate", base_url="https://localhost/v1",
        model="local-model", api_key="private-placeholder",
    )
    serialized = json.dumps(report)
    assert report["accuracy"] == 1.0
    assert report["categories"]["math"]["correct"] == 2
    assert "private-placeholder" not in serialized



def test_compare_reports_requires_identical_dataset_fingerprint(tmp_path) -> None:
    first = tmp_path / "first.json"
    second = tmp_path / "second.json"
    first.write_text(json.dumps({
        "dataset_sha256": "same", "model_alias": "model-a", "model": "a",
        "accuracy": 0.75, "completed": 4, "failed": 0,
        "mean_latency_ms": 20, "median_latency_ms": 19, "categories": {},
    }), encoding="utf-8")
    second.write_text(json.dumps({
        "dataset_sha256": "same", "model_alias": "model-b", "model": "b",
        "accuracy": 0.8, "completed": 4, "failed": 0,
        "mean_latency_ms": 25, "median_latency_ms": 24, "categories": {},
    }), encoding="utf-8")
    result = compare_reports([first, second])
    assert len(result["models"]) == 2
    assert result["models"][1]["accuracy"] == 0.8

    second.write_text(json.dumps({"dataset_sha256": "different"}), encoding="utf-8")
    with pytest.raises(ValueError, match="same benchmark dataset fingerprint"):
        compare_reports([first, second])
