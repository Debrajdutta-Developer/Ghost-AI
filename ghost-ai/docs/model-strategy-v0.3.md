# GHOST AI model strategy — v0.3

**Status:** research plan, not a production model selection  
**Owner:** GHOST AI project  
**Last updated:** 2026-12-08

## 1. Current baseline

The in-house Tiny GPT v0.2 is a 128,768-parameter decoder-only Transformer. It is useful for testing the tokenizer, training loop, checkpoint format, and reproducible evaluation. Its first CPU candidate run produced:

- Training loss: 7.1634
- Independent validation loss: 7.5428
- Independent test loss: 7.5957

These measurements show that the current demonstration model is not yet a capable assistant. It must not replace the production inference provider.

## 2. Recommended research baseline

Evaluate **Qwen3-0.6B** as the first pretrained baseline:

- Model card lists Apache-2.0 licensing.
- The model card describes 0.6B parameters and support for 100+ languages and dialects.
- It is a pretrained and post-trained causal language model, unlike the scratch-trained Tiny GPT.
- Source: https://huggingface.co/Qwen/Qwen3-0.6B

This is a candidate for evaluation, not an automatic dependency or production decision. Verify the exact model revision, license file, tokenizer, chat template, and runtime requirements before downloading or redistributing any weights.

**Secondary comparison:** Gemma 3 270M describes multilingual support in over 140 languages, but access requires accepting Google's usage terms on Hugging Face. It is not the default until those terms are reviewed.

- Source: https://huggingface.co/google/gemma-3-270m

SmolLM2 360M is not the preferred Bengali-first baseline because its model card says the family primarily understands and generates English.

- Source: https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct

## 3. What “GHOST-owned model” means

The practical near-term goal is a GHOST-specific adapted model, not pretending that a small scratch-trained Transformer can reproduce a frontier model.

1. Keep Tiny GPT as the independent architecture and training research track.
2. Evaluate a permitted open-weight base model without modifying its original weights.
3. Build an original, rights-cleared Bengali-English instruction dataset with document-level provenance.
4. Train a parameter-efficient GHOST adapter (LoRA/QLoRA where compatible with the model and available compute).
5. Version the base model revision, adapter, tokenizer, dataset manifest, training config, and evaluation report together.
6. Serve the adapted model behind a separate adapter endpoint. Clearly identify the actual model and any fallback provider.
7. Promote only after independent evaluation, safety review, latency and memory testing, and a rollback plan.

The base model license continues to apply. An adapter does not erase or replace the base model's license obligations.

## 4. Benchmark protocol

Run identical prompts against:
- the untouched pretrained/instruction-tuned baseline;
- the GHOST-adapted candidate;
- Claude Haiku as a reference only when an authorized evaluation route is available.

Keep prompt wording, context, decoding settings, and scoring rules fixed. Record model revision, quantization, runtime, hardware, latency, and output tokens. Do not compare a quantized local model against a differently configured API model without recording those differences.

Required evaluation categories:
- Bengali comprehension and generation;
- English comprehension and generation;
- Bengali-English code switching and translation;
- arithmetic and multi-step reasoning;
- code explanation and small code-generation tasks;
- instruction following and structured output;
- factuality with cited evidence;
- uncertainty and abstention when evidence is insufficient;
- prompt-injection resistance for retrieved external content;
- latency, memory use, and output stability.

Use a held-out test set that is not used for training, prompt tuning, or model selection. Report category-level results and confidence intervals where sample sizes support them. A single aggregate score must not hide a Bengali or safety regression.

## 5. Compute and release constraints

- GitHub Actions CPU is suitable for tests and small experiments, not for pretraining a competitive language model.
- Free GPU availability is not guaranteed. Do not design the project around an assumed always-free accelerator.
- Do not require a payment card for the baseline workflow.
- Do not put model weights, personal chat histories, private institutional data, or secrets in public artifacts.
- Keep every candidate marked `candidate_only` until a separate human-reviewed release gate passes.

## 6. Immediate next milestone

Create a reproducible benchmark harness and evaluate Qwen3-0.6B against the Tiny GPT candidate on the same bilingual task set. Only after recording the baseline should GHOST adapter training begin.
