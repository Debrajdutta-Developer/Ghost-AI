# GHOST AI Python Foundation

This Python subproject contains evidence-aware research records, verification controls, and the first local learning prototype.

## Local student-model prototype

The first learning milestone is a deliberately small **multinomial Naive Bayes text classifier**. It is trained locally from a synthetic, reviewed dataset and uses only the Python standard library. It classifies task categories (tutoring, research, coding); it does not generate natural-language answers and is not a frontier language model.

The prototype demonstrates:
- explicit provenance and license metadata for each example;
- consent, rights-clearance, verification, and human-review gates;
- strict separation of train, validation, and test splits;
- local training with no external AI API;
- held-out evaluation and a versioned JSON model artifact;
- candidate-only status: no automatic production promotion.

### Setup

```bash
cd ghost-ai
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

### Train and evaluate

```bash
python -m ghost_ai.learning.cli train \
  --dataset data/synthetic_learning.jsonl \
  --output artifacts/tiny-student-candidate.json
```

### Run tests

```bash
pytest
```

The sample corpus is synthetic and authored for this prototype. Do not add user conversations, private attachments, confidential materials, or external teacher outputs unless explicit permission, rights, provenance, and retention requirements have been satisfied.

This prototype is a first engineering milestone only. It is not connected to the public chat UI, does not consult teacher models, does not enroll distributed workers, and does not provide independent generative inference.
