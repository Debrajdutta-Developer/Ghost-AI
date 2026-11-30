from ghost_ai.learning.model import DatasetRecord, TinyTextClassifier
from ghost_ai.learning.neural_student import TinyNeuralStudent

def record(record_id, text, label, split):
    return DatasetRecord(record_id, text, label, "synthetic", "synthetic", True, True, True, True, split)

def test_neural_student_round_trip():
    train = [record("1","python code","coding","train"), record("2","algebra math","tutoring","train")]
    validation = [record("3","python programming","coding","validation"), record("4","solve algebra","tutoring","validation")]
    model = TinyNeuralStudent(feature_count=32, hidden_size=8, epochs=20).fit(train)
    report = model.evaluate(validation)
    assert report.total == 2
    restored = TinyNeuralStudent.from_dict(model.to_dict())
    assert restored.predict("python code") == model.predict("python code")

def test_unapproved_training_record_is_rejected_by_curator():
    raw = record("1","python code","coding","train")
    blocked = DatasetRecord(raw.record_id, raw.text, raw.label, raw.source, raw.license_id,
                            False, raw.rights_cleared, raw.verified, raw.human_approved, raw.split)
    from ghost_ai.learning.model import curate_records
    assert curate_records([blocked], "train") == []
