# GHOST AI — Orchestration & Independent Learning Phases

This document records the implementation sequence for the current engineering track. The public chat UI remains unchanged.

## Completed in this track

1. Central model routing — deterministic selection between default and advanced tiers.
2. Budget preservation — routine requests remain on the default tier.
3. Advanced escalation — complex, verification, evidence, and experiment work can use the advanced tier.
4. Controlled fallback — advanced provider rate-limit failures can downgrade once to the default tier.
5. Independent review — advanced requests may obtain a second model opinion without treating consensus as truth.
6. Teacher-neutral intake — external teacher answers enter as untrusted, pending candidates.
7. Rights/consent gates — candidate export requires explicit rights, consent, verification, and human approval.
8. Dataset provenance — dataset versions can record a manifest hash and approval state.
9. Model provenance — candidate artifacts can record artifact hash, dataset version, benchmark state, and safety state.
10. Candidate-only release gate — registry primitives never mark a model as production-ready automatically.
11. Distributed-worker contract — future workers receive bounded job contracts with resource and sandbox-path limits; no remote code execution is implemented.
12. CI verification — TypeScript and Python tests remain part of the repository CI pipeline.

## Safety boundaries

- No API key is stored in source control.
- Teacher responses are candidates, not ground truth.
- User conversations are not silently added to training data.
- Confidential institutional material is not included in public datasets or documentation.
- Distributed workers are not trusted to execute arbitrary commands.
- Production release requires human approval and a rollback path.
- The current learning registry is metadata-only; it does not train or deploy models.

## Next engineering track

The next bounded work should be a real dataset manifest/export pipeline followed by a small neural student-model experiment. GPU availability must be detected rather than assumed.
