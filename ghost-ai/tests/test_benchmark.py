from ghost_ai.learning.benchmark import benchmark_classifier
from ghost_ai.learning.model import DatasetRecord, TinyTextClassifier

def record(record_id, text, label, split):
    return DatasetRecord(record_id, text, label, "synthetic", "synthetic", True, True, True, True, split)

def test_benchmark_is_candidate_only():
    model = TinyTextClassifier().fit([record("1","write python code","coding","train"),
                                      record("2","learn algebra","tutoring","train")])
    report = benchmark_classifier(model, [record("3","python programming","coding","validation")],
                                  [record("4","solve algebra","tutoring","test")])
    assert report["benchmark_status"] == "passed"
    assert report["release_status"] == "candidate_only"
    assert report["human_release_required"] is True
