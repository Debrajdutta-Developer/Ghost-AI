from pathlib import Path

import pytest
torch = pytest.importorskip("torch")

from ghost_ai.learning.tiny_gpt import (
    ByteTokenizer, GPTConfig, GhostTinyGPT, load_gpt_checkpoint,
    save_gpt_checkpoint, train_gpt,
)


def test_byte_tokenizer_round_trip() -> None:
    tokenizer = ByteTokenizer()
    text = "GHOST AI — গবেষণা"
    assert tokenizer.decode(tokenizer.encode(text)) == text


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
    assert metrics["training_bytes"] > metrics["validation_bytes"] > 0
    assert metrics["test_bytes"] == metrics["validation_bytes"]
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
