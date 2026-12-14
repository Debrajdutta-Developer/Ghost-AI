"""Compare model benchmark reports only when dataset fingerprints match."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def compare_reports(paths: list[str | Path]) -> dict[str, Any]:
    if len(paths) < 2:
        raise ValueError("At least two model reports are required for comparison")
    reports = [json.loads(Path(path).read_text(encoding="utf-8")) for path in paths]
    fingerprints = {report.get("dataset_sha256") for report in reports}
    if None in fingerprints or len(fingerprints) != 1:
        raise ValueError("Reports must use the same benchmark dataset fingerprint")
    summaries = []
    for report in reports:
        summaries.append({
            "model_alias": report.get("model_alias"),
            "model": report.get("model"),
            "model_revision": report.get("model_revision"),
            "runtime": report.get("runtime"),
            "hardware": report.get("hardware"),
            "generation": report.get("generation"),
            "accuracy": report.get("accuracy"),
            "completed": report.get("completed"),
            "failed": report.get("failed"),
            "mean_latency_ms": report.get("mean_latency_ms"),
            "median_latency_ms": report.get("median_latency_ms"),
            "categories": report.get("categories", {}),
        })
    return {
        "schema_version": "1.0",
        "dataset_sha256": next(iter(fingerprints)),
        "models": summaries,
        "interpretation": (
            "This comparison is limited to the supplied objective benchmark. "
            "It is not a general intelligence ranking and does not replace human review."
        ),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compare GHOST AI model benchmark reports")
    parser.add_argument("reports", nargs="+", help="At least two JSON report paths")
    parser.add_argument("--output", help="Optional JSON comparison output path")
    args = parser.parse_args(argv)
    result = compare_reports(args.reports)
    rendered = json.dumps(result, ensure_ascii=False, indent=2)
    if args.output:
        output = Path(args.output)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
