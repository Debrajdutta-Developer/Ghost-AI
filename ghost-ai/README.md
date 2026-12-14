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


### Train the neural student and produce its weight manifest

```bash
python -m ghost_ai.learning.cli train-neural \
  --dataset data/synthetic_learning.jsonl \
  --output artifacts/neural-student-candidate.json
```

The end-to-end `pipeline` command also writes
`neural-student-candidate.json` and
`neural-student-manifest.json`. The manifest records the exact architecture,
dataset-manifest hash, train/validation/test counts, held-out metrics, and
SHA-256 of the weight artifact. CI publishes both files in the
`ghost-ai-learning-candidate-reports` artifact.

These weights are a small hashed-bag-of-words classifier with a ReLU hidden
layer and softmax output. They are genuine trained parameters, but they do
**not** constitute a generative language model or an independently capable
assistant. They remain candidate-only and are not connected to production.

### Run tests

```bash
pytest
```

The sample corpus is synthetic and authored for this prototype. Do not add user conversations, private attachments, confidential materials, or external teacher outputs unless explicit permission, rights, provenance, and retention requirements have been satisfied.

This prototype is a first engineering milestone only. It is not connected to the public chat UI, does not consult teacher models, does not enroll distributed workers, and does not provide independent generative inference.



## First generative model experiment: GHOST Tiny GPT

GHOST Tiny GPT is a separate, optional PyTorch experiment: a decoder-only
Transformer trained with next-token prediction on an original, synthetic
Bengali-English corpus. Its current candidate uses a deterministic byte-level
BPE tokenizer with a 256-byte fallback vocabulary; the byte tokenizer remains
available as a baseline. It has trainable attention, feed-forward, token-embedding,
and positional-embedding weights. It is a genuine autoregressive language
model, but its tiny scale and tiny corpus make its outputs limited and often
incorrect. It is not a general-purpose assistant or production model.

Install the optional training dependency and train locally:

```bash
pip install -e ".[dev,ml]"
python -m ghost_ai.learning.cli train-gpt \
  --corpus data/synthetic_gpt_corpus.txt \
  --output artifacts/ghost-tiny-gpt.pt \
  --steps 120
```

The command writes a PyTorch checkpoint and a JSON manifest containing the
architecture, parameter count, corpus SHA-256, separate training/validation/
test losses and bits-per-byte metrics, and checkpoint SHA-256. The CI workflow
runs the bounded experiment and publishes both candidate files. All model
artifacts remain `candidate_only`; no automatic production promotion occurs.

Generate a short sample from a trained checkpoint:

```bash
python -m ghost_ai.learning.cli generate-gpt \
  --checkpoint artifacts/ghost-tiny-gpt.pt \
  --prompt "Reliable research requires" \
  --max-new-tokens 80
```

The model repeats the prompt and continues it. Its synthetic-corpus training
means generated text is only a demonstration and must not be treated as
reliable factual output. The BPE tokenizer learns at most 64 merges from the training corpus and saves
the exact merge table in the checkpoint, so inference uses the same token IDs.
Unseen characters remain encodable through the 256-byte fallback. The measured
token-count reduction is corpus-specific and is not evidence of better language
understanding. The 128-token context and synthetic corpus are small engineering
fixtures, not representative language datasets.

## Teacher-answer intake and review

The provider-neutral intake boundary is implemented in
`ghost_ai.learning.teacher_ingestion`. Teacher answers start as pending,
unverified candidates. The module records provider/model provenance, a prompt
digest, citations, and explicit storage, output-rights, and consent declarations.
Personal or confidential data is rejected by declared flags; this is not an
automatic privacy detector.

A human reviewer must confirm rights, consent, evidence, and verification
before a candidate can be exported into the existing dataset record format.
The module does not call a provider, automatically store chat history, train a
model, or promote a model. See
[the ingestion and review guide](docs/teacher-answer-ingestion.md).

Run the complete test suite with `pytest` from this directory.


## Federated-learning research simulation

A reproducible, synthetic FedAvg experiment now compares centralized and federated logistic-regression baselines under label-skewed client shards. It reports held-out accuracy and approximate communication volume. It is explicitly a plaintext simulation, **not MPC, secure aggregation, differential privacy, or a privacy guarantee**. See [the experiment method and limits](docs/federated-learning-simulation.md).


## Reproducible model benchmark

The objective benchmark runner can evaluate any OpenAI-compatible chat-completions endpoint, including a local inference server. It uses only the Python standard library and does not require an API key when the endpoint is local or unauthenticated.

Install the package, then configure the endpoint without placing credentials in source control:

```bash
cd ghost-ai
pip install -e ".[dev]"
export GHOST_BENCH_API_KEY  # populate this securely in the shell environment
python -m ghost_ai.learning.eval_harness \
  --dataset data/model_benchmark_v1.jsonl \
  --alias "Qwen3-0.6B candidate" \
  --base-url "http://127.0.0.1:8000/v1" \
  --model "qwen3-0.6b" \
  --revision "exact-model-revision-or-tag" \
  --runtime "local-inference-server" \
  --hardware "record-the-actual-runtime-hardware" \
  --output artifacts/qwen3-benchmark.json
```

Run the same dataset and settings against each candidate. The key is read from the environment and never written into the report. For an endpoint that does not require authentication, omit the environment variable. Do not commit API keys or benchmark reports containing private prompts.

Compare two or more reports only when they have the same dataset fingerprint:

```bash
python -m ghost_ai.learning.compare_benchmarks \
  artifacts/qwen3-benchmark.json \
  artifacts/ghost-adapter-benchmark.json \
  --output artifacts/model-comparison.json
```

The initial authored dataset checks arithmetic, simple logic, code tracing, Bengali comprehension, Bengali-English translation, scientific reasoning, basic defensive security concepts, uncertainty handling, and instruction following. Its objective scoring is intentionally narrow. It does not measure open-ended quality, robust reasoning, factuality across domains, or safety comprehensively. Human review and a larger held-out benchmark are required before any model promotion.

For fair comparisons, keep dataset fingerprint, prompts, temperature, output limit, and runtime conditions identical. Record the actual model revision and hardware/runtime separately. A model that fails to respond is counted as a failed case, not silently excluded from the accuracy denominator.
