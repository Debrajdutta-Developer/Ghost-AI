from pathlib import Path

import pytest
torch = pytest.importorskip("torch")

from ghost_ai.learning.tiny_gpt import (
    BytePairTokenizer, ByteTokenizer, GPTConfig, GhostTinyGPT,
    load_gpt_checkpoint, save_gpt_checkpoint, train_gpt,
)


def test_byte_tokenizer_round_trip() -> None:
    tokenizer = ByteTokenizer()
    text = "GHOST AI — গবেষণা"
    assert tokenizer.decode(tokenizer.encode(text)) == text


def test_bpe_round_trip_determinism_and_byte_fallback() -> None:
    text = ("GHOST AI গবেষণা এবং evidence verification. " * 30) + "🛰️"
    first = BytePairTokenizer.train(text, vocab_size=300)
    second = BytePairTokenizer.train(text, vocab_size=300)
    assert first.to_dict() == second.to_dict()
    assert first.decode(first.encode(text)) == text
    assert first.decode(first.encode("অজানা শব্দ 🧪")) == "অজানা শব্দ 🧪"
    assert first.vocab_size >= 256


def test_bpe_reduces_repeated_bilingual_sequence_length() -> None:
    text = "GHOST AI গবেষণা evidence verification " * 80
    tokenizer = BytePairTokenizer.train(text, vocab_size=320)
    assert len(tokenizer.encode(text)) < len(ByteTokenizer().encode(text))


def test_transformer_forward_and_causal_shape() -> None:
    model = GhostTinyGPT(GPTConfig(context_length=16, d_model=16, n_heads=4, n_layers=1))
    ids = torch.randint(0, 256, (2, 12))
    logits, loss = model(ids, ids)
    assert logits.shape == (2, 12, 256)
    assert loss is not None and torch.isfinite(loss)


def test_training_checkpoint_and_generation(tmp_path: Path) -> None:
    corpus = torch.tensor(ByteTokenizer().encode(
        ("GHOST AI studies evidence, science, and reliable research. " * 80)
    ))
    config = GPTConfig(context_length=16, d_model=16, n_heads=4, n_layers=1)
    model, metrics = train_gpt(corpus, config=config, steps=2, batch_size=2)
    assert metrics["training_loss"] > 0
    path = tmp_path / "tiny-gpt.pt"
    save_gpt_checkpoint(model, path, metadata={"test_provenance": "unit-test"})
    payload = torch.load(path, map_location="cpu", weights_only=True)
    assert payload["metadata"]["test_provenance"] == "unit-test"
    restored = load_gpt_checkpoint(path)
    output = restored.generate("GHOST", max_new_tokens=8, top_k=8)
    assert output.startswith("GHOST")
    assert path.stat().st_size > 0


def test_bpe_checkpoint_restores_merge_table_and_generation(tmp_path: Path) -> None:
    text = "GHOST AI গবেষণা এবং evidence verification. " * 80
    tokenizer = BytePairTokenizer.train(text, vocab_size=280)
    corpus = torch.tensor(tokenizer.encode(text))
    config = GPTConfig(
        vocab_size=tokenizer.vocab_size, context_length=16,
        d_model=16, n_heads=4, n_layers=1,
    )
    model, _ = train_gpt(corpus, config=config, steps=2, batch_size=2, tokenizer=tokenizer)
    path = tmp_path / "bpe-gpt.pt"
    save_gpt_checkpoint(model, path)
    restored = load_gpt_checkpoint(path)
    assert restored.tokenizer.to_dict() == tokenizer.to_dict()
    assert restored.generate("GHOST AI", max_new_tokens=4, top_k=4).startswith("GHOST AI")


def test_causal_attention_does_not_read_future_tokens() -> None:
    model = GhostTinyGPT(GPTConfig(context_length=16, d_model=16, n_heads=4, n_layers=1))
    model.eval()
    first = torch.randint(0, 256, (1, 12))
    changed = first.clone()
    changed[:, 7:] = (changed[:, 7:] + 37) % 256
    first_logits, _ = model(first)
    changed_logits, _ = model(changed)
    assert torch.allclose(first_logits[:, :7], changed_logits[:, :7], atol=1e-6)


def test_training_reports_separate_held_out_test_metrics() -> None:
    corpus = torch.tensor(ByteTokenizer().encode(
        ("Evidence requires provenance. Experiments need controls. " * 100)
    ))
    config = GPTConfig(context_length=16, d_model=16, n_heads=4, n_layers=1)
    _, metrics = train_gpt(corpus, config=config, steps=2, batch_size=2, seed=19)
    assert metrics["training_tokens"] > metrics["validation_tokens"] > 0
    assert metrics["test_tokens"] == metrics["validation_tokens"]
    assert metrics["training_loss"] > 0
    assert metrics["validation_loss"] > 0
    assert metrics["test_loss"] > 0
    assert metrics["seed"] == 19


def test_bilingual_corpus_contains_bengali_and_english() -> None:
    corpus_path = Path(__file__).parents[1] / "data" / "synthetic_gpt_corpus.txt"
    text = corpus_path.read_text(encoding="utf-8")
    assert "Reliable research" in text
    assert "নির্ভরযোগ্য গবেষণা" in text
    tokenizer = ByteTokenizer()
    sample = "GHOST AI গবেষণা ও evidence verification"
    assert tokenizer.decode(tokenizer.encode(sample)) == sample



def test_training_supports_independent_held_out_corpora_and_scheduler_metrics() -> None:
    tokenizer = ByteTokenizer()
    training = torch.tensor(tokenizer.encode(
        ("Training text explains algorithms, evidence, and software systems. " * 40)
    ))
    validation = torch.tensor(tokenizer.encode(
        ("Validation discusses scientific observations and reproducible experiments. " * 12)
    ))
    test = torch.tensor(tokenizer.encode(
        ("Held out test material covers databases, security, and uncertainty. " * 12)
    ))
    config = GPTConfig(context_length=16, d_model=16, n_heads=4, n_layers=1)
    _, metrics = train_gpt(
        training, config=config, steps=8, batch_size=2, seed=23,
        validation_corpus=validation, test_corpus=test,
        warmup_steps=2, eval_interval=2, patience=3,
    )
    assert metrics["independent_evaluation_corpora"] == 1.0
    assert metrics["validation_tokens"] == validation.numel()
    assert metrics["test_tokens"] == test.numel()
    assert metrics["completed_steps"] <= 8
    assert metrics["best_step"] >= 1
    assert metrics["best_validation_loss"] > 0


def test_training_requires_validation_and_test_corpora_as_a_pair() -> None:
    tokenizer = ByteTokenizer()
    training = torch.tensor(tokenizer.encode("training sequence " * 100))
    validation = torch.tensor(tokenizer.encode("validation sequence " * 20))
    config = GPTConfig(context_length=16, d_model=16, n_heads=4, n_layers=1)
    with pytest.raises(ValueError, match="both validation_corpus and test_corpus"):
        train_gpt(training, config=config, steps=2, validation_corpus=validation)
