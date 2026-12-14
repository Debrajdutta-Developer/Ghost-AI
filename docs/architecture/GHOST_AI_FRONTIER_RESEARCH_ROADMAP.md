# GHOST AI — Frontier Research Intelligence Roadmap

## Product priority

GHOST AI is the first application in The Ghost ecosystem. GHOST OS is paused as a design-only track until the AI application reaches its agreed product milestones. The existing chat interface stays intact; task/persona routing is automatic on the backend and never grants permissions.

## Unified intelligence core

One core routes tasks to specialized execution strategies:
- conversational assistance;
- professor/tutor explanations;
- research and scientific analysis;
- software and engineering development;
- design and prototyping;
- controlled defensive cybersecurity research.

There is no user-facing persona selector. Identity, authorization and permissions are independent of persona.

## Research engine — first priority

Every substantial research task should move through an explicit workflow:

1. **Problem decomposition:** clarify objective, scope, constraints, sub-questions and measurable success criteria.
2. **Knowledge baseline:** separate supplied facts, model background knowledge, assumptions and unknowns.
3. **Source discovery:** retrieve permitted literature and primary sources when retrieval tools are configured. Preserve title, author, publication, date, DOI/URL and exact claim provenance. Never fabricate citations.
4. **Evidence ledger:** register supporting, contradicting and neutral evidence; record reliability, date, source limitations and provenance.
5. **Hypothesis generation:** produce falsifiable alternatives, confidence rationale and explicit rejection criteria.
6. **Counter-hypothesis review:** seek competing explanations, confounders, edge cases and disconfirming evidence.
7. **Experiment design:** define controls, variables, baselines, datasets, metrics, sample/replication needs, reproducibility metadata and safety limits.
8. **Sandboxed execution:** run only approved, bounded experiments in isolated environments; capture inputs, code revision, environment, outputs and artifact hashes.
9. **Independent verification:** use separate checks, independent reviewers or formal methods where appropriate. Model agreement is not proof.
10. **Research report:** produce a traceable report with conclusions, evidence, uncertainty, limitations, failures and next experiments.
11. **Discovery gate:** only promote a discovery claim after reproducible evidence and required human review.

The current API improvement adds structured research plan, evidence gaps and counterarguments to AI responses. It does not yet perform live source retrieval, experiment execution or proof verification.

## Teacher–student learning and model independence

External AI providers are optional teacher models, not the permanent intelligence core:
- gather candidate explanations from permitted providers;
- treat all teacher outputs as untrusted candidates;
- compare claims and identify disagreement;
- verify claims against rights-cleared sources and reproducible tests;
- create datasets only from licensed, public-domain, owned or explicitly consented material;
- retain provenance, consent, license, quality labels and reviewer decisions;
- train candidate student models in isolated experiments;
- benchmark against fixed held-out suites, regression tests and safety evaluations;
- publish a new model version only after human approval, signed artifact provenance and rollback readiness.

Never scrape private prompts, extract hidden reasoning, proprietary weights or restricted data. User conversations are not training data without explicit informed consent.

## Distributed and privacy-preserving learning

The current FedAvg implementation is a synthetic research simulation only. Future research must separately evaluate:
- non-IID client data and client dropout;
- reproducibility across seeds and participant counts;
- update integrity and malicious-client robustness;
- secure aggregation and vetted MPC/SMPC protocols;
- differential privacy with measured privacy/utility trade-offs;
- communication, energy and compute overhead;
- authenticated, opt-in, bounded and revocable worker enrollment.

Federated learning alone is not a privacy guarantee. Never expose raw participant data or execute arbitrary remote code on contributor devices. No real participant devices are enrolled in the current prototype.

## Knowledge, memory and retrieval

- project-scoped, user-controlled memory with source provenance;
- retrieval over approved documents and research records;
- versioned knowledge snapshots and deletion/retention controls;
- tenant and user isolation for institutional work;
- citations linked to actual source records, not model-generated guesses.

## Engineering and scientific compute

- repository-aware code analysis and safe patch proposals;
- dependency, test, build and regression analysis;
- reproducible Python and scientific-compute workers;
- simulation and benchmark harnesses;
- hardware/robotics/semiconductor design support as research workflows, not unreviewed physical control;
- sandboxed execution, resource quotas, artifact hashes and rollback.

## Controlled defensive cybersecurity

Permitted scope: authorized defensive architecture review, threat modeling, secure configuration, detection engineering, log analysis, incident triage, vulnerability understanding and remediation planning.

Hard boundaries:
- deny by default without trusted institutional identity and explicit server-side scope;
- per-tool authorization, tenant isolation, audit and revocation;
- human approval for consequential changes;
- isolated lab execution only where explicitly authorized;
- no offensive intrusion, credential theft, persistence, evasion, malware deployment or weaponization;
- persona inference never grants access.

## Evaluation and release discipline

Measure task-specific performance rather than claiming "most advanced":
- factuality and citation validity;
- calibration and uncertainty;
- hypothesis falsifiability;
- evidence coverage and contradiction handling;
- reproducibility and benchmark accuracy;
- code patch test pass rate;
- security-policy adherence and prompt-injection resistance;
- latency, reliability and cost;
- privacy leakage and tenant isolation.

Maintain frozen benchmark sets, adversarial tests, regression baselines, model/data versioning, human release approval and rollback.

## Delivery order

1. Research response quality and structured research briefs.
2. Source retrieval with provenance and evidence ledger.
3. Persistent research projects, memory and knowledge retrieval.
4. Independent review and verification workflows.
5. Safe experiment runner and reproducible benchmarks.
6. Teacher-student data pipeline and candidate training.
7. Federated-learning robustness and privacy research.
8. Unified orchestration across engineering, science, design and defensive security.
9. Institutional hardening, external security review and acceptance tests.
10. Only after the AI milestones: resume GHOST OS implementation one milestone at a time.

## Honest current status

Existing: React/TypeScript/Express application, provider abstraction, adaptive routing, research domain model, hypothesis/evidence/experiment/verification records, restricted defensive cybersecurity authorization, human approval and audit infrastructure, small candidate-learning prototypes and a synthetic FedAvg simulation.

Newly added: structured AI research plans, evidence gaps and counterarguments, plus stricter instructions against fabricated citations and false claims of executed experiments.

Not yet complete: live source retrieval, durable multi-tenant research persistence, full research memory/retrieval, independent formal verification, sandboxed general experiment execution, trained generative foundation model, production institutional identity integration, production deployment review and independent certification.

This roadmap is an engineering plan, not a claim of current capability, institutional acceptance or certification.
