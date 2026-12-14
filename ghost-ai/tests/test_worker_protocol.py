import pytest

from ghost_ai.learning.worker_protocol import (
    LearningJob,
    WorkerCapabilities,
    validate_job_for_worker,
)


def worker() -> WorkerCapabilities:
    return WorkerCapabilities(
        worker_id="worker-test",
        status="enrolled",
        max_cpu_seconds=120,
        max_memory_mb=512,
        allowed_job_kinds=("train", "evaluate"),
    )


def test_valid_job_is_accepted() -> None:
    validate_job_for_worker(
        worker(),
        LearningJob("job-1", "0.1.0", "train", 60, 256, "artifacts/model.json"),
    )


@pytest.mark.parametrize(
    "job",
    [
        LearningJob("job-2", "0.1.0", "benchmark", 60, 256, "artifacts/model.json"),
        LearningJob("job-3", "0.1.0", "train", 121, 256, "artifacts/model.json"),
        LearningJob("job-4", "0.1.0", "train", 60, 513, "artifacts/model.json"),
        LearningJob("job-5", "0.1.0", "train", 60, 256, "../escape.json"),
    ],
)
def test_worker_bounds_are_enforced(job: LearningJob) -> None:
    with pytest.raises(ValueError):
        validate_job_for_worker(worker(), job)


def test_revoked_worker_cannot_accept_jobs() -> None:
    revoked = WorkerCapabilities(
        worker_id="worker-revoked",
        status="revoked",
        max_cpu_seconds=120,
        max_memory_mb=512,
        allowed_job_kinds=("train",),
    )
    with pytest.raises(ValueError):
        validate_job_for_worker(
            revoked,
            LearningJob("job-6", "0.1.0", "train", 30, 128, "artifacts/model.json"),
        )
