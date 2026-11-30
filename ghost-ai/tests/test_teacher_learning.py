from pathlib import Path
from ghost_ai.learning.export import export_approved_records
from ghost_ai.learning.review import detect_disagreement, find_duplicates, review_candidate
from ghost_ai.learning.teacher import new_candidate

def candidate(candidate_id, answer, approved=False):
    item = new_candidate(candidate_id=candidate_id, provider="example-provider",
        provider_model="example-model", task="explain recursion", prompt="Explain recursion.",
        answer=answer, consent_granted=True, rights_cleared=True, provenance_verified=True)
    if approved:
        object.__setattr__(item, "human_status", "approved")
    return item

def test_candidate_stays_pending_until_human_approval():
    assert review_candidate(candidate("a", "A recursive function calls itself.")).status == "pending"

def test_duplicate_detection():
    assert len(find_duplicates([candidate("a", "Same answer."), candidate("b", "same   answer.")])) == 1

def test_disagreement_requires_human_review():
    assert detect_disagreement([candidate("a", "Answer one."), candidate("b", "Answer two.")])[0]["requires_human_review"] is True

def test_only_approved_candidates_export(tmp_path: Path):
    output = tmp_path / "training.jsonl"
    count = export_approved_records([candidate("a", "Approved.", True), candidate("b", "Pending.")],
                                    output_path=output, label="research")
    assert count == 1
    assert "teacher-a" in output.read_text(encoding="utf-8")


def test_teacher_candidate_rejects_string_boolean_values():
    import pytest
    from ghost_ai.learning.teacher import TeacherCandidate

    payload = candidate("strict", "An answer.").to_dict()
    payload["consent_granted"] = "false"
    with pytest.raises(ValueError, match="consent_granted must be a boolean"):
        TeacherCandidate.from_dict(payload)


def test_teacher_candidate_jsonl_loader_rejects_duplicate_ids(tmp_path: Path):
    import json
    import pytest
    from ghost_ai.learning.teacher import load_candidates

    item = candidate("duplicate", "An answer.").to_dict()
    path = tmp_path / "candidates.jsonl"
    path.write_text(json.dumps(item) + "\\n" + json.dumps(item) + "\\n", encoding="utf-8")
    with pytest.raises(ValueError, match="Duplicate teacher candidate_id"):
        load_candidates(path)


def test_teacher_cli_exports_only_explicitly_approved_candidates(tmp_path: Path):
    import json
    from ghost_ai.learning.cli import teacher_export_command

    approved = candidate("approved", "Approved response.", True).to_dict()
    pending = candidate("pending", "Pending response.").to_dict()
    source = tmp_path / "candidates.jsonl"
    source.write_text(json.dumps(approved) + "\\n" + json.dumps(pending) + "\\n", encoding="utf-8")
    output = tmp_path / "training.jsonl"

    assert teacher_export_command(str(source), str(output), "research", "train") == 0
    rows = [json.loads(line) for line in output.read_text(encoding="utf-8").splitlines()]
    assert len(rows) == 1
    assert rows[0]["record_id"] == "teacher-approved"


def test_review_queue_preserves_human_approval():
    from ghost_ai.learning.review import review_candidate

    approved = candidate("approved-queue", "Approved answer.", True)
    decision = review_candidate(approved)
    assert decision.status == "approved"
    assert decision.reason == "human_approved"
