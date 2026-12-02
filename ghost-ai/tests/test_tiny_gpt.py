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
    save_gpt_checkpoint(model, path)
    restored = load_gpt_checkpoint(path)
    output = restored.generate("GHOST", max_new_tokens=8, top_k=8)
    assert output.startswith("GHOST")
    assert path.stat().st_size > 0
