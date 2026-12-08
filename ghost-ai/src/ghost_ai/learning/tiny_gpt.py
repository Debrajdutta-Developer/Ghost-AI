"""Tiny decoder-only Transformer and lossless UTF-8 tokenizers for GHOST AI.

The byte tokenizer is retained as a baseline. BytePairTokenizer is a small,
deterministic corpus-trained BPE prototype with byte fallback. Both remain
research-only; this tiny model is not a capable general assistant.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable

import torch
from torch import nn
from torch.nn import functional as F


@dataclass(frozen=True)
class GPTConfig:
    vocab_size: int = 256
    context_length: int = 128
    d_model: int = 64
    n_heads: int = 4
    n_layers: int = 2
    dropout: float = 0.0

    def validate(self) -> None:
        if self.vocab_size < 256:
            raise ValueError("Tokenizer vocabulary must include all 256 byte fallback tokens")
        if self.context_length < 8 or self.d_model < 8:
            raise ValueError("context_length and d_model are too small")
        if self.n_heads < 1 or self.d_model % self.n_heads:
            raise ValueError("d_model must be divisible by n_heads")
        if self.n_layers < 1 or not 0.0 <= self.dropout < 1.0:
            raise ValueError("Invalid transformer depth or dropout")


class ByteTokenizer:
    """Lossless UTF-8 byte tokenizer with a fixed 256-token vocabulary."""

    vocab_size = 256
    tokenizer_type = "utf8-byte-256"

    def encode(self, text: str) -> list[int]:
        return list(text.encode("utf-8"))

    def decode(self, tokens: Iterable[int]) -> str:
        values = [int(token) for token in tokens]
        if any(token < 0 or token > 255 for token in values):
            raise ValueError("Token outside byte vocabulary")
        return bytes(values).decode("utf-8", errors="replace")

    def to_dict(self) -> dict[str, object]:
        return {"type": self.tokenizer_type, "vocab_size": self.vocab_size}

    @classmethod
    def from_dict(cls, payload: dict[str, object]) -> "ByteTokenizer":
        if payload.get("type") != cls.tokenizer_type or payload.get("vocab_size") != 256:
            raise ValueError("Invalid byte-tokenizer metadata")
        return cls()


class BytePairTokenizer:
    """Deterministic byte-level BPE with a complete UTF-8 byte fallback."""

    tokenizer_type = "utf8-byte-bpe"

    def __init__(self, merges: list[tuple[int, int]] | None = None) -> None:
        self.merges = list(merges or [])
        self._token_bytes: list[bytes] = [bytes([value]) for value in range(256)]
        for left, right in self.merges:
            if left < 0 or right < 0 or left >= len(self._token_bytes) or right >= len(self._token_bytes):
                raise ValueError("BPE merge references an unknown token")
            self._token_bytes.append(self._token_bytes[left] + self._token_bytes[right])
        self.vocab_size = len(self._token_bytes)

    @classmethod
    def train(cls, text: str, *, vocab_size: int = 320, min_pair_frequency: int = 2) -> "BytePairTokenizer":
        if vocab_size < 256 or vocab_size > 4096 or min_pair_frequency < 2:
            raise ValueError("Invalid BPE vocabulary size or minimum pair frequency")
        tokens = list(text.encode("utf-8"))
        if len(tokens) < 2:
            raise ValueError("BPE training text must contain at least two UTF-8 bytes")
        merges: list[tuple[int, int]] = []
        while 256 + len(merges) < vocab_size:
            counts = Counter(zip(tokens, tokens[1:]))
            if not counts:
                break
            best_pair, frequency = min(
                counts.items(), key=lambda item: (-item[1], item[0][0], item[0][1])
            )
            if frequency < min_pair_frequency:
                break
            new_id = 256 + len(merges)
            merged: list[int] = []
            index = 0
            while index < len(tokens):
                if index + 1 < len(tokens) and (tokens[index], tokens[index + 1]) == best_pair:
                    merged.append(new_id)
                    index += 2
                else:
                    merged.append(tokens[index])
                    index += 1
            tokens = merged
            merges.append(best_pair)
        return cls(merges)

    def encode(self, text: str) -> list[int]:
        tokens = list(text.encode("utf-8"))
        for merge_index, pair in enumerate(self.merges):
            new_id = 256 + merge_index
            merged: list[int] = []
            index = 0
            while index < len(tokens):
                if index + 1 < len(tokens) and (tokens[index], tokens[index + 1]) == pair:
                    merged.append(new_id)
                    index += 2
                else:
                    merged.append(tokens[index])
                    index += 1
            tokens = merged
        return tokens

    def decode(self, tokens: Iterable[int]) -> str:
        output = bytearray()
        for token in tokens:
            token_id = int(token)
            if token_id < 0 or token_id >= self.vocab_size:
                raise ValueError("Token outside BPE vocabulary")
            output.extend(self._token_bytes[token_id])
        return bytes(output).decode("utf-8", errors="replace")

    def to_dict(self) -> dict[str, object]:
        return {
            "type": self.tokenizer_type,
            "vocab_size": self.vocab_size,
            "merges": [[left, right] for left, right in self.merges],
        }

    @classmethod
    def from_dict(cls, payload: dict[str, object]) -> "BytePairTokenizer":
        if payload.get("type") != cls.tokenizer_type:
            raise ValueError("Unknown tokenizer type")
        raw_merges = payload.get("merges")
        if not isinstance(raw_merges, list):
            raise ValueError("BPE merge table is missing")
        merges: list[tuple[int, int]] = []
        for pair in raw_merges:
            if not isinstance(pair, list) or len(pair) != 2:
                raise ValueError("Malformed BPE merge")
            merges.append((int(pair[0]), int(pair[1])))
        tokenizer = cls(merges)
        if payload.get("vocab_size") != tokenizer.vocab_size:
            raise ValueError("BPE vocabulary size does not match merge table")
        return tokenizer


def tokenizer_from_dict(payload: dict[str, object]) -> ByteTokenizer | BytePairTokenizer:
    tokenizer_type = payload.get("type")
    if tokenizer_type == ByteTokenizer.tokenizer_type:
        return ByteTokenizer.from_dict(payload)
    if tokenizer_type == BytePairTokenizer.tokenizer_type:
        return BytePairTokenizer.from_dict(payload)
    raise ValueError("Unsupported GHOST GPT tokenizer")


class CausalSelfAttentionBlock(nn.Module):
    def __init__(self, config: GPTConfig) -> None:
        super().__init__()
        self.norm1 = nn.LayerNorm(config.d_model)
        self.attention = nn.MultiheadAttention(
            config.d_model, config.n_heads, dropout=config.dropout, batch_first=True
        )
        self.norm2 = nn.LayerNorm(config.d_model)
        self.mlp = nn.Sequential(
            nn.Linear(config.d_model, 4 * config.d_model),
            nn.GELU(),
            nn.Linear(4 * config.d_model, config.d_model),
            nn.Dropout(config.dropout),
        )

    def forward(self, x: torch.Tensor, causal_mask: torch.Tensor) -> torch.Tensor:
        normalized = self.norm1(x)
        attended, _ = self.attention(
            normalized, normalized, normalized, attn_mask=causal_mask,
            need_weights=False,
        )
        x = x + attended
        return x + self.mlp(self.norm2(x))


class GhostTinyGPT(nn.Module):
    """Decoder-only Transformer trained by next-token prediction."""

    FORMAT_VERSION = 2

    def __init__(
        self, config: GPTConfig | None = None,
        tokenizer: ByteTokenizer | BytePairTokenizer | None = None,
    ) -> None:
        super().__init__()
        self.config = config or GPTConfig()
        self.config.validate()
        self.tokenizer = tokenizer or ByteTokenizer()
        if self.config.vocab_size != self.tokenizer.vocab_size:
            raise ValueError("Model vocabulary size must match tokenizer vocabulary")
        self.token_embedding = nn.Embedding(self.config.vocab_size, self.config.d_model)
        self.position_embedding = nn.Embedding(self.config.context_length, self.config.d_model)
        self.blocks = nn.ModuleList(
            CausalSelfAttentionBlock(self.config) for _ in range(self.config.n_layers)
        )
        self.final_norm = nn.LayerNorm(self.config.d_model)
        self.language_head = nn.Linear(self.config.d_model, self.config.vocab_size, bias=False)
        self.language_head.weight = self.token_embedding.weight

    def forward(
        self, token_ids: torch.Tensor, targets: torch.Tensor | None = None
    ) -> tuple[torch.Tensor, torch.Tensor | None]:
        if token_ids.ndim != 2 or token_ids.shape[1] > self.config.context_length:
            raise ValueError("Expected [batch, sequence] within configured context length")
        if token_ids.numel() and (
            token_ids.min().item() < 0 or token_ids.max().item() >= self.config.vocab_size
        ):
            raise ValueError("Input token outside model vocabulary")
        _, length = token_ids.shape
        positions = torch.arange(length, device=token_ids.device)
        x = self.token_embedding(token_ids) + self.position_embedding(positions)[None, :, :]
        causal_mask = torch.triu(
            torch.ones(length, length, dtype=torch.bool, device=token_ids.device), diagonal=1
        )
        for block in self.blocks:
            x = block(x, causal_mask)
        logits = self.language_head(self.final_norm(x))
        loss = None
        if targets is not None:
            if targets.shape != token_ids.shape:
                raise ValueError("Targets must match input token shape")
            loss = F.cross_entropy(logits.reshape(-1, self.config.vocab_size), targets.reshape(-1))
        return logits, loss

    @torch.no_grad()
    def generate(
        self, prompt: str, *, max_new_tokens: int = 80, temperature: float = 0.8,
        top_k: int = 40, seed: int = 7,
    ) -> str:
        if max_new_tokens < 0 or max_new_tokens > 512:
            raise ValueError("max_new_tokens must be between 0 and 512")
        if temperature <= 0 or top_k < 1:
            raise ValueError("temperature and top_k must be positive")
        encoded = self.tokenizer.encode(prompt)
        if not encoded:
            encoded = [32]
        device = next(self.parameters()).device
        ids = torch.tensor([encoded], dtype=torch.long, device=device)
        generator = torch.Generator(device=device).manual_seed(seed)
        self.eval()
        for _ in range(max_new_tokens):
            context = ids[:, -self.config.context_length:]
            logits, _ = self(context)
            next_logits = logits[:, -1, :] / temperature
            count = min(top_k, next_logits.shape[-1])
            values, indices = torch.topk(next_logits, count)
            filtered = torch.full_like(next_logits, float("-inf"))
            filtered.scatter_(1, indices, values)
            probabilities = F.softmax(filtered, dim=-1)
            next_token = torch.multinomial(probabilities, 1, generator=generator)
            ids = torch.cat((ids, next_token), dim=1)
        return self.tokenizer.decode(ids[0].tolist())


def load_corpus(
    path: str | Path, tokenizer: ByteTokenizer | BytePairTokenizer | None = None
) -> torch.Tensor:
    text = Path(path).read_text(encoding="utf-8")
    encoded = (tokenizer or ByteTokenizer()).encode(text)
    if len(encoded) < 64:
        raise ValueError("Training corpus must contain at least 64 tokens")
    return torch.tensor(encoded, dtype=torch.long)


def train_gpt(
    corpus: torch.Tensor, *, config: GPTConfig | None = None, steps: int = 120,
    batch_size: int = 8, learning_rate: float = 3e-4, seed: int = 7,
    tokenizer: ByteTokenizer | BytePairTokenizer | None = None,
    validation_corpus: torch.Tensor | None = None,
    test_corpus: torch.Tensor | None = None,
    warmup_steps: int = 10,
    min_learning_rate: float = 1e-5,
    eval_interval: int = 20,
    patience: int = 5,
) -> tuple[GhostTinyGPT, dict[str, float]]:
    """Train a candidate with AdamW, warm-up/cosine decay and best-validation restore.

    Pass independent validation_corpus and test_corpus tensors for source-separated
    evaluation. Without them, a contiguous 80/10/10 split is retained for backwards
    compatibility and must not be interpreted as source-level generalization.
    """
    tok = tokenizer or ByteTokenizer()
    cfg = config or GPTConfig(vocab_size=tok.vocab_size)
    cfg.validate()
    if cfg.vocab_size != tok.vocab_size:
        raise ValueError("Model vocabulary size must match tokenizer vocabulary")
    if steps < 1 or batch_size < 1 or learning_rate <= 0:
        raise ValueError("Invalid training configuration")
    if warmup_steps < 0 or eval_interval < 1 or patience < 1 or min_learning_rate < 0:
        raise ValueError("Invalid scheduler or evaluation configuration")
    if min_learning_rate > learning_rate:
        raise ValueError("min_learning_rate cannot exceed learning_rate")
    if corpus.ndim != 1 or corpus.numel() < cfg.context_length * 3:
        raise ValueError("Training corpus must be 1D and large enough for the context length")
    if corpus.min().item() < 0 or corpus.max().item() >= cfg.vocab_size:
        raise ValueError("Corpus contains token outside configured vocabulary")

    torch.manual_seed(seed)
    if (validation_corpus is None) != (test_corpus is None):
        raise ValueError("Provide both validation_corpus and test_corpus, or neither")
    if validation_corpus is None:
        split_train = int(corpus.numel() * 0.8)
        split_validation = int(corpus.numel() * 0.9)
        train_data = corpus[:split_train]
        validation_data = corpus[split_train:split_validation]
        test_data = corpus[split_validation:]
    else:
        train_data, validation_data, test_data = corpus, validation_corpus, test_corpus
    assert test_data is not None
    for name, data in (("training", train_data), ("validation", validation_data), ("test", test_data)):
        if data.ndim != 1 or data.numel() <= cfg.context_length + 1:
            raise ValueError(f"{name} corpus must be 1D and exceed context_length + 1 tokens")
        if data.min().item() < 0 or data.max().item() >= cfg.vocab_size:
            raise ValueError(f"{name} corpus contains token outside configured vocabulary")

    model = GhostTinyGPT(cfg, tok)
    optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate, weight_decay=0.1)
    generator = torch.Generator().manual_seed(seed)

    def batch(source: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        starts = torch.randint(
            0, source.numel() - cfg.context_length - 1, (batch_size,), generator=generator
        )
        x = torch.stack([source[i:i + cfg.context_length] for i in starts])
        y = torch.stack([source[i + 1:i + cfg.context_length + 1] for i in starts])
        return x, y

    @torch.no_grad()
    def evaluate(source: torch.Tensor) -> float:
        model.eval()
        last_start = source.numel() - cfg.context_length - 1
        starts = torch.linspace(
            0, last_start, steps=min(32, last_start + 1), dtype=torch.long
        ).unique()
        weighted_losses = []
        for offset in range(0, starts.numel(), batch_size):
            chunk = starts[offset:offset + batch_size]
            x = torch.stack([source[int(i):int(i) + cfg.context_length] for i in chunk])
            y = torch.stack([source[int(i) + 1:int(i) + cfg.context_length + 1] for i in chunk])
            _, loss = model(x, y)
            assert loss is not None
            weighted_losses.append(loss * chunk.numel())
        return float((torch.stack(weighted_losses).sum() / starts.numel()).item())

    best_validation = float("inf")
    best_state: dict[str, torch.Tensor] | None = None
    best_step = 0
    stale_evaluations = 0
    completed_steps = 0
    evaluation_steps = sorted(set([1, steps, *range(eval_interval, steps + 1, eval_interval)]))

    model.train()
    for step in range(1, steps + 1):
        if warmup_steps and step <= warmup_steps:
            scheduled_lr = learning_rate * step / warmup_steps
        else:
            decay_steps = max(1, steps - warmup_steps)
            progress = min(1.0, max(0.0, (step - warmup_steps) / decay_steps))
            cosine = 0.5 * (1.0 + torch.cos(torch.tensor(progress * 3.141592653589793)).item())
            scheduled_lr = min_learning_rate + (learning_rate - min_learning_rate) * cosine
        for group in optimizer.param_groups:
            group["lr"] = scheduled_lr
        x, y = batch(train_data)
        _, loss = model(x, y)
        assert loss is not None
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        completed_steps = step

        if step in evaluation_steps:
            validation_loss = evaluate(validation_data)
            if validation_loss < best_validation:
                best_validation = validation_loss
                best_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}
                best_step = step
                stale_evaluations = 0
            else:
                stale_evaluations += 1
            if stale_evaluations >= patience:
                break
            model.train()

    if best_state is not None:
        model.load_state_dict(best_state)
    training_loss = evaluate(train_data)
    validation_loss = evaluate(validation_data)
    test_loss = evaluate(test_data)
    return model, {
        "training_loss": training_loss,
        "validation_loss": validation_loss,
        "test_loss": test_loss,
        "training_bits_per_token": training_loss / 0.6931471805599453,
        "validation_bits_per_token": validation_loss / 0.6931471805599453,
        "test_bits_per_token": test_loss / 0.6931471805599453,
        "training_tokens": float(train_data.numel()),
        "validation_tokens": float(validation_data.numel()),
        "test_tokens": float(test_data.numel()),
        "steps": float(steps),
        "completed_steps": float(completed_steps),
        "best_step": float(best_step),
        "seed": float(seed),
        "best_validation_loss": best_validation,
        "early_stopped": float(completed_steps < steps),
        "independent_evaluation_corpora": float(validation_corpus is not None),
        "final_learning_rate": float(optimizer.param_groups[0]["lr"]),
    }


def save_gpt_checkpoint(
    model: GhostTinyGPT, path: str | Path, *, metadata: dict[str, object] | None = None
) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    torch.save({
        "format_version": GhostTinyGPT.FORMAT_VERSION,
        "architecture": asdict(model.config),
        "tokenizer": model.tokenizer.to_dict(),
        "state_dict": model.state_dict(),
        "release_status": "candidate_only",
        "metadata": metadata or {},
    }, destination)


def load_gpt_checkpoint(path: str | Path) -> GhostTinyGPT:
    payload = torch.load(Path(path), map_location="cpu", weights_only=True)
    if not isinstance(payload, dict) or payload.get("format_version") not in (1, GhostTinyGPT.FORMAT_VERSION):
        raise ValueError("Unsupported GHOST GPT checkpoint")
    config = GPTConfig(**payload["architecture"])
    tokenizer_payload = payload.get("tokenizer")
    tokenizer = (
        tokenizer_from_dict(tokenizer_payload)
        if isinstance(tokenizer_payload, dict)
        else ByteTokenizer()
    )
    model = GhostTinyGPT(config, tokenizer)
    model.load_state_dict(payload["state_dict"], strict=True)
    model.eval()
    return model
