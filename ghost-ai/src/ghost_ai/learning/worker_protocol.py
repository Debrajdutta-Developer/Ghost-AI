"""Safe protocol objects for future distributed learning workers.

This module defines the contract only. It does not execute remote commands.
Workers must be explicitly enrolled and jobs remain bounded, auditable, and
revocable.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal


JobKind = Literal["train", "evaluate", "benchmark"]
WorkerStatus = Literal["enrolled", "revoked", "suspended"]


@dataclass(frozen=True)
class WorkerCapabilities:
    worker_id: str
    status: WorkerStatus
    max_cpu_seconds: int
    max_memory_mb: int
    allowed_job_kinds: tuple[JobKind, ...]


@dataclass(frozen=True)
class LearningJob:
    job_id: str
    dataset_version: str
    job_kind: JobKind
    max_cpu_seconds: int
    max_memory_mb: int
    artifact_output: str


def validate_job_for_worker(worker: WorkerCapabilities, job: LearningJob) -> None:
    if worker.status != "enrolled":
        raise ValueError("worker is not enrolled")
    if job.job_kind not in worker.allowed_job_kinds:
        raise ValueError("job kind is not allowed for this worker")
    if job.max_cpu_seconds <= 0 or job.max_cpu_seconds > worker.max_cpu_seconds:
        raise ValueError("job CPU budget exceeds worker limit")
    if job.max_memory_mb <= 0 or job.max_memory_mb > worker.max_memory_mb:
        raise ValueError("job memory budget exceeds worker limit")
    if not job.artifact_output or job.artifact_output.startswith("/") or ".." in job.artifact_output:
        raise ValueError("artifact output must stay inside the worker sandbox")
