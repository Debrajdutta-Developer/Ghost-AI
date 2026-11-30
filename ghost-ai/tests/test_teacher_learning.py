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
