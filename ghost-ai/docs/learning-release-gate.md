# Learning Release Gate

A model candidate can move through the learning pipeline only when its inputs
and evaluation state satisfy explicit gates.

## Dataset gate

A record must have consent, rights clearance, verification, and human approval.
The dataset manifest is hashed so the exact training set can be linked to a
candidate artifact.

## Model gate

A candidate records its artifact hash, dataset ID/version, benchmark state,
and safety state. Registry metadata always sets release status to candidate_only.

## Production gate

Benchmark success is not production authorization. A human release decision is
required after benchmark and safety evaluation. The registry does not publish,
deploy, or self-promote a model.

## Distributed training boundary

Future workers remain opt-in, authenticated, resource-bounded, revocable, and
sandboxed. The current learning code does not accept arbitrary remote commands
or provider-supplied executable code.
