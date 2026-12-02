# Federated learning: first controlled simulation

## Research question

Under a deliberately label-skewed (non-IID) synthetic data split, how does a simple
Federated Averaging (FedAvg) loop compare with centralized training in held-out
accuracy and communication volume?

This is a first reproducible experiment, not a claim of a new MPC/SMC protocol.

## Run

From `ghost-ai/`:

```bash
python - <<'PY'
import json
from ghost_ai.learning.federated_simulation import run_federated_experiment
print(json.dumps(run_federated_experiment().to_dict(), indent=2))
PY
pytest
```

## Method

- Four simulated participants hold separate, label-skewed synthetic shards.
- Each participant performs local logistic-regression updates.
- The coordinator averages model deltas weighted by each participant's sample count.
- A centralized baseline trains on the union of the same training shards.
- Both models are evaluated on the same held-out synthetic test set.
- Communication is estimated from the UTF-8 JSON bytes of plaintext model-delta messages.
  The centralized raw-data baseline is an approximate JSON encoding of the training set.

## Security and interpretation limits

**This simulation provides no cryptographic privacy.** Model updates are plaintext and
may leak information. Keeping raw examples on simulated clients is not equivalent to
confidentiality. There is no MPC, secure aggregation, differential privacy, authentication,
transport encryption, malicious-client defence, or formal threat model.

The byte counts are protocol-level estimates, not network measurements. The synthetic
dataset is not evidence of real-world utility. Results must not be described as a
government-certified system, a secure MPC implementation, or a novel discovery.

## Next research gates

1. Add multiple seeds and confidence intervals.
2. Add controlled client dropout and stronger non-IID distributions.
3. Compare against a published, independently reproducible baseline.
4. Only then evaluate a vetted secure-aggregation/MPC implementation with a documented
   threat model and independent review.
