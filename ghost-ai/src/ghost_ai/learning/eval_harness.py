"""Provider-neutral evaluation for GHOST AI model candidates.

Targets OpenAI-compatible chat-completions endpoints, including local servers.
API keys are read from environment variables and are never written to reports.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import statistics
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit


@dataclass(frozen=True)
class BenchmarkCase:
    case_id: str
    category: str
    language: str
    prompt: str
    expected: str
    acceptable: tuple[str, ...]
    scoring: str = "exact"
    tolerance: float = 0.0


def load_cases(path: str | Path) -> list[BenchmarkCase]:
    cases: list[BenchmarkCase] = []
    seen: set[str] = set()
    with Path(path).open(encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, start=1):
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            try:
                raw = json.loads(line)
                case = BenchmarkCase(
                    case_id=str(raw["id"]),
                    category=str(raw["category"]),
                    language=str(raw["language"]),
                    prompt=str(raw["prompt"]),
                    expected=str(raw["expected"]),
                    acceptable=tuple(str(x) for x in raw.get("acceptable", [])),
                    scoring=str(raw.get("scoring", "exact")),
                    tolerance=float(raw.get("tolerance", 0.0)),
                )
            except (KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
                raise ValueError(f"Invalid benchmark row at line {line_number}: {exc}") from exc
            if not case.case_id or case.case_id in seen:
                raise ValueError(f"Missing or duplicate benchmark id at line {line_number}")
            if case.scoring not in {"exact", "contains", "numeric"}:
                raise ValueError(f"Unsupported scoring mode at line {line_number}")
            if not case.prompt.strip() or not case.expected.strip():
                raise ValueError(f"Prompt and expected answer are required at line {line_number}")
            if case.tolerance < 0 or not math.isfinite(case.tolerance):
                raise ValueError(f"Invalid numeric tolerance at line {line_number}")
            seen.add(case.case_id)
            cases.append(case)
    if not cases:
        raise ValueError("Benchmark dataset contains no cases")
    return cases


def normalize_answer(value: str) -> str:
    value = re.sub(r"\s+", " ", value)
    return value.strip().strip("\"'“”‘’").casefold().strip(" .,:;!?।")


def score_answer(case: BenchmarkCase, output: str) -> bool:
    candidates = (case.expected, *case.acceptable)
    normalized = normalize_answer(output)
    if case.scoring == "exact":
        return normalized in {normalize_answer(item) for item in candidates}
    if case.scoring == "contains":
        return any(normalize_answer(item) in normalized for item in candidates)
    if case.scoring == "numeric":
        # Numeric cases require a numeric-only response. Extracting the first
        # number from prose can incorrectly award credit for an explanation
        # that merely mentions the expected value.
        ascii_output = output.translate(str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")).strip()
        if not re.fullmatch(r"[-+]?(?:\d+(?:\.\d*)?|\.\d+)", ascii_output):
            return False
        try:
            actual = float(ascii_output)
            expected = float(case.expected)
        except ValueError:
            return False
        return math.isfinite(actual) and abs(actual - expected) <= case.tolerance
    return False


def _safe_endpoint(base_url: str) -> str:
    parsed = urlsplit(base_url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("base URL must be an absolute HTTP(S) URL")
    if parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("base URL must not contain credentials, query parameters, or fragments")
    return base_url.rstrip("/") + "/chat/completions"


def request_completion(
    *, base_url: str, model: str, prompt: str, api_key: str | None,
    timeout: float = 45.0, max_tokens: int = 128,
) -> tuple[str, dict[str, Any]]:
    if timeout <= 0 or max_tokens < 1:
        raise ValueError("timeout and max_tokens must be positive")
    payload = json.dumps({
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0,
        "max_tokens": max_tokens,
        "stream": False,
    }).encode("utf-8")
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    request = urllib.request.Request(_safe_endpoint(base_url), data=payload, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Provider returned HTTP {exc.code}") from None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Provider request failed: {type(exc).__name__}") from None
    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        raise RuntimeError("Provider response did not contain choices[0].message.content") from None
    if not isinstance(content, str):
        raise RuntimeError("Provider response content was not text")
    usage = data.get("usage", {})
    safe_usage = {
        key: usage[key] for key in ("prompt_tokens", "completion_tokens", "total_tokens")
        if isinstance(usage, dict) and isinstance(usage.get(key), (int, float))
    }
    return content, safe_usage


def run_benchmark(
    *, cases: list[BenchmarkCase], alias: str, base_url: str, model: str,
    api_key: str | None = None, timeout: float = 45.0, max_tokens: int = 128,
    model_revision: str | None = None, runtime: str | None = None, hardware: str | None = None,
) -> dict[str, Any]:
    if not alias.strip() or not model.strip():
        raise ValueError("Model alias and model identifier are required")
    results: list[dict[str, Any]] = []
    for case in cases:
        started = time.perf_counter()
        try:
            output, usage = request_completion(
                base_url=base_url, model=model, prompt=case.prompt,
                api_key=api_key, timeout=timeout, max_tokens=max_tokens,
            )
            elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
            results.append({
                "id": case.case_id, "category": case.category, "language": case.language,
                "status": "ok", "correct": score_answer(case, output),
                "output": output, "latency_ms": elapsed_ms, "usage": usage,
            })
        except (RuntimeError, ValueError) as exc:
            results.append({
                "id": case.case_id, "category": case.category, "language": case.language,
                "status": "error", "correct": False, "error": str(exc),
                "latency_ms": round((time.perf_counter() - started) * 1000, 2), "usage": {},
            })

    completed = [item for item in results if item["status"] == "ok"]
    categories: dict[str, dict[str, int]] = {}
    for item in results:
        bucket = categories.setdefault(item["category"], {"total": 0, "completed": 0, "correct": 0})
        bucket["total"] += 1
        bucket["completed"] += int(item["status"] == "ok")
        bucket["correct"] += int(item["correct"])
    latencies = [float(item["latency_ms"]) for item in completed]
    dataset_payload = [
        {
            "id": item.case_id, "category": item.category, "language": item.language,
            "prompt": item.prompt, "expected": item.expected,
            "acceptable": list(item.acceptable), "scoring": item.scoring,
            "tolerance": item.tolerance,
        }
        for item in cases
    ]
    dataset_sha256 = hashlib.sha256(
        json.dumps(dataset_payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    return {
        "schema_version": "1.0",
        "dataset_sha256": dataset_sha256,
        "model_alias": alias,
        "model": model,
        "model_revision": model_revision,
        "runtime": runtime,
        "hardware": hardware,
        "generation": {"temperature": 0, "max_tokens": max_tokens},
        "endpoint_host": urlsplit(base_url).hostname,
        "dataset_cases": len(cases),
        "completed": len(completed),
        "failed": len(results) - len(completed),
        "correct": sum(int(item["correct"]) for item in results),
        "accuracy": round(sum(int(item["correct"]) for item in results) / len(results), 4),
        "mean_latency_ms": round(statistics.fmean(latencies), 2) if latencies else None,
        "median_latency_ms": round(statistics.median(latencies), 2) if latencies else None,
        "categories": categories,
        "results": results,
        "limitations": [
            "Objective answer checks do not measure open-ended helpfulness or reasoning quality.",
            "A small authored benchmark is not a representative measure of general intelligence.",
            "Compare models with the same prompts, decoding settings, hardware/runtime conditions, and dataset revision.",
            "Review safety, factuality, instruction following, and Bengali quality separately before any release decision.",
        ],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run the GHOST AI objective model benchmark")
    parser.add_argument("--dataset", default="data/model_benchmark_v1.jsonl")
    parser.add_argument("--alias", required=True, help="Non-secret display name for this run")
    parser.add_argument("--base-url", required=True, help="OpenAI-compatible endpoint base URL")
    parser.add_argument("--model", required=True, help="Provider model identifier")
    parser.add_argument("--revision", help="Exact model revision or immutable tag, when available")
    parser.add_argument("--runtime", help="Inference runtime, e.g. vLLM, llama.cpp, or hosted API")
    parser.add_argument("--hardware", help="Hardware description for reproducibility")
    parser.add_argument("--api-key-env", default="GHOST_BENCH_API_KEY", help="Environment variable containing the API key")
    parser.add_argument("--timeout", type=float, default=45.0)
    parser.add_argument("--max-tokens", type=int, default=128)
    parser.add_argument("--output", required=True, help="JSON report output path")
    args = parser.parse_args(argv)

    api_key = os.environ.get(args.api_key_env) or None
    cases = load_cases(args.dataset)
    report = run_benchmark(
        cases=cases, alias=args.alias, base_url=args.base_url, model=args.model,
        api_key=api_key, timeout=args.timeout, max_tokens=args.max_tokens,
        model_revision=args.revision, runtime=args.runtime, hardware=args.hardware,
    )
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "model_alias": report["model_alias"], "completed": report["completed"],
        "failed": report["failed"], "accuracy": report["accuracy"],
        "mean_latency_ms": report["mean_latency_ms"], "report": str(output),
    }, ensure_ascii=False))
    return 0 if report["failed"] == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
