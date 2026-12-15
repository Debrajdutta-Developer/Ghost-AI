# GHOST AI — Project State & Continuity Log

> **BYOC connector update — 2026-12-15 (feature branch, not production):** Branch `feat/byoc-render-vercel-readonly` adds encrypted, owner-scoped, read-only Render service and Vercel project connectors, provider capability routes, Settings UI controls, tests, and migration 017 to expand provider IDs. The chat path is restored to the existing server-side AIProvider streaming pipeline and the browser-local WebLLM model file is removed, so the browser does not download model weights. This branch has not been merged or deployed. No production migration, Worker deployment, Hyperdrive binding, API-token onboarding, or paid resource provisioning has occurred. Render/Vercel inventory access is not AI inference compute; no free-tier quota or unlimited inference is promised.

> **Current production correction — 2026-12-10:** Neon project `Ghost-AI`, database `ghost_ai`, production branch `main` now has Cloud-Mesh migrations 001–009 applied. A pre-migration backup branch `pre-cloud-mesh-migrations-2026-12-10` was created first. The existing `ghost_ai_source_runtime` role has the required Cloud-Mesh grants; RLS remains enforced, and privileged OAuth/security-gate functions are not executable by PUBLIC. The detailed verification record is `docs/cloud-mesh/PRODUCTION_MIGRATION_RECORD.md`. Cloudflare has no Cloud-Mesh Hyperdrive, Worker or Pages project configured; no Worker deployment or OAuth secret provisioning has occurred. This correction supersedes older statements below that say production Neon migrations have not happened.


> Durable hand-off record. Read this before changing code; inspect live repository and CI state rather than trusting historical entries.

Last updated: 2026-12-10  
Repository: https://github.com/Debrajdutta-Developer/Ghost-AI  
Default branch: main  
Latest verified main commit at this update: 6aef059a30f49c74dac18186903b9df1cc43e356

## Current Cloud-Mesh status

# Cloud-Mesh current state — 2026-12-10

**Repository:** `Debrajdutta-Developer/Ghost-AI`  
**Default branch:** `main`  
**Current main commit at this update:** `6aef059a30f49c74dac18186903b9df1cc43e356`

## Verified merged work
- PR #8 — GDELT live news and Open-Meteo weather API routes and manual Live Data panel.
- PR #10 — search-discovery provider-count regression fix.
- PR #11 — Cloud-Mesh orchestration core, capability registry, task state machine, idempotency model and quota scheduler.
- PR #12 — Hono Worker control plane, Managed Auth JWT verification, task approval routes, PostgreSQL task/idempotency repositories, RLS and GitHub Actions verification.
- PR #14 — encrypted provider vault, owner-scoped grants and OAuth state persistence.
- PR #15 — GitHub and Google Drive OAuth routes, refresh/revocation, Google Drive backup, GitHub App token issuer, security-gate dispatch/webhook/API verification, exact-SHA Pages deployment and rollback workflows.
- PR #16 — provider execution boundary with grant/scope/approval checks, idempotency replay, independent verification and audit hooks.
- PR #20 — restricted runtime-role grants and migration 009; runtime roles retain RLS and do not receive BYPASSRLS.
- PR #21 — architecture dossier, roadmap, acceptance criteria, and refreshed project continuity documentation.

## CI evidence
- Main CI run [48583514903](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48583514903) passed on main SHA `ad2a6753411fa2de28ef8ed8ca2d81a53b9efb95`.
- PR #21 documentation CI run [48583399242](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48583399242) passed on its exact head.
- Main CI run [48583848209](https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48583848209) was in progress for the PR #21 merge commit when last checked; re-check before treating current main as green.

## Implemented but not yet wired/production-configured
- Shared provider execution runner, durable PostgreSQL idempotency ledger and RLS-scoped execution audit repository exist. The runner is not yet invoked by Worker task routes.
- Cloudflare Pages and Neon Management adapters exist as bounded, sanitized read-only adapters. They are not yet exposed through Worker capability routes and there are no Cloudflare/Neon account connection flows.
- Google Drive backup performs server-side owner-scoped export of tasks, task events, security-gate runs and execution audit events; the Drive client supports versioned upload, retention pruning and owner-bound snapshot validation.
- Restore endpoint validates a Drive snapshot and owner binding only. It does not restore database rows. No cryptographic checksum or restore transaction is implemented.
- Runtime role migration 009 is in the repository and CI-tested. Production database roles, migrations and bindings have not been provisioned.

## Remaining blockers before production use
1. Wire the provider execution runner to authenticated Worker routes with explicit capability registry entries and owner-scoped grant resolution.
2. Add Cloudflare and Neon account connection/onboarding and expose only the currently implemented read-only operations first.
3. Add disposable GitHub and Google OAuth end-to-end tests.
4. Add safe, transactional, owner-only restore with a non-empty-target policy and independent verification; add a content checksum before claiming backup integrity.
5. Configure non-production Worker/Hyperdrive and restricted database roles, then perform OAuth and end-to-end deployment dry-runs.
6. Configure production secrets/protected environment and deploy only after successful non-production evidence and explicit release approval.

## Production safety
No production Neon migration, Cloudflare Worker/Pages deployment, GitHub OAuth app secret, Google OAuth app secret, GitHub App key, webhook secret or vault key was configured in this work. Render configuration remains unchanged. Never place credentials in Git, logs, prompts or project documentation. Keep `/readyz` fail-closed until execution wiring, provider verification, durable audit/reconciliation and end-to-end checks are complete.


## Product vision and working roles

GHOST AI is intended to become a Frontier Research Intelligence platform, not merely a chatbot. It distinguishes facts, hypotheses, evidence, experiments, proofs and verified discoveries. Its long-term scope includes scientific research, engineering, design and defensive cybersecurity under strict authorization.

ChatGPT acts as architecture/review partner; Google AI Studio may implement bounded changes when available. All changes must be inspected, tested, and recorded. Preserve the existing chat UI unless explicitly asked to change it.

## Technical foundation

- React + TypeScript + Vite with Express API.
- Gemini and FreeModel provider boundary.
- Python learning prototype under `ghost-ai/`.
- Cloud-Mesh under `src/cloud-mesh/`: Hono Worker control plane, Managed Auth JWT verification, Neon/PostgreSQL RLS repositories, encrypted provider vault, OAuth and GitHub Actions gate workflows.
- Secrets remain server-side. Never commit keys or ask the user to paste secrets into chat.
- Defensive cybersecurity and authorized testing only.

## Historical continuity

The earlier sections below record the product direction and previous milestones. Their dated statuses are historical; the Current Cloud-Mesh status above is authoritative for the current implementation.

## 1. Product vision

GHOST AI is intended to become a **Frontier Research Intelligence** platform, not merely a general-purpose AI assistant. Its mission is to explore the boundaries of human knowledge and develop experimentally or formally verifiable scientific and technological advances. Its research scope extends across current human knowledge and unresolved problems in mathematics, science, and technology; this is an ambition, not a claim that every open problem can be solved.

Core intelligence layers:
1. **Scientific Intelligence:** research, mathematics, theoretical computer science, quantum information, cryptography, physics, chemistry, materials science, AI/ML, hypothesis formation, proofs, evidence, and discovery validation.
2. **Engineering Intelligence:** software and hardware architecture, semiconductor/chip concepts, algorithms, simulations, robotics, prototypes, testing, and iteration.
3. **Controlled Security Intelligence:** cybersecurity research, vulnerability analysis, threat modeling, detection engineering, and defensive innovation under strict authorization and safeguards.

Long-term capability areas:
- Frontier scientific research: source discovery, literature synthesis, question decomposition, evidence comparison, uncertainty tracking, unsolved mathematics and theoretical computer science, quantum cryptography/computing/information, advanced AI/ML, physics, chemistry, and materials science.
- Discovery: generate falsifiable hypotheses, design safe experiments, analyze results, and verify claims.
- Engineering and invention: software/hardware architecture, algorithms, semiconductor concepts, robotics, simulations, prototypes, repository-aware development, testing, debugging, and maintained project context.
- Design: product/UI/UX reasoning, design systems, prototypes, and visual asset workflows.
- Defensive cybersecurity: authorized security assessment, threat modeling, secure architecture, log analysis, detection engineering, vulnerability analysis, and remediation guidance.
- General conversation: ordinary questions should remain natural and should not be forced into research workflows.

The platform must distinguish facts, hypotheses, evidence, experiments, proofs, verification, and accepted discoveries. It must never fabricate evidence or present an unverified hypothesis as fact. Claims about solving major open problems (including Millennium Prize Problems) require rigorous proof and independent expert review; no capability guarantee is implied.

**Controlled Security / Restricted Mode:** the public-facing product is defensive-security-only. Any more sensitive research capability must remain unavailable by default and restricted to explicitly authorized, isolated research environments. Enforce this server-side with least-privilege permissions, isolated execution, access controls, audit logs, and human approval. A hidden UI toggle is not a security boundary. No autonomous attacks, malware deployment, or unauthorized access. The system cannot grant itself permission or remove its own restrictions.

**Hybrid Autonomous Evolution:** GHOST AI may propose changes to its own architecture, algorithms, tools, and reasoning workflows; it must test them in an isolated sandbox, evaluate them against benchmarks, preserve rollback, and report results. Human approval is required before changes reach production or alter core system/security policies. No uncontrolled self-modifying production code.

## 2. Agreed working roles

### ChatGPT
Acts as senior architect, researcher, developer, and reviewer:
- Own architecture and technical decisions.
- Research unfamiliar technologies and validate claims.
- Inspect actual repository state and code before proposing changes.
- Prepare precise implementation tasks and correction prompts.
- Review diffs, tests, security, and behavior.
- Maintain this continuity log after each completed task.

### Google AI Studio
Acts as the implementation/coding agent when the user has available quota:
- Implement the assigned, bounded task.
- Sync with the latest GitHub main branch before editing.
- Run relevant checks and tests.
- Push changes / open a PR as directed.
- Report exact changed files, commit/PR, test output, and remaining issues.

Do not assume Google AI Studio quota is available. If its limit has not reset, do not wait idly: ChatGPT may inspect and work directly through the connected GitHub integration when appropriate.

### Verification rule
Never accept "done" or "green" as proof by itself. Verify the actual commit, changed files, CI checks, and relevant behavior. Do not claim deployment: as of this log, the user says GHOST AI is being viewed in Google AI Studio and has NOT been deployed to Render or Vercel.

## 3. Current technical foundation

- Repository: `Debrajdutta-Developer/Ghost-AI`
- Stack: React + TypeScript + Vite, with Express server/API.
- Gemini integration retained.
- Provider boundary supports Gemini and FreeModel.
- Python foundation under `ghost-ai/` is retained as a separate subproject for future scientific-compute integration.
- Secrets must remain server-side. Never commit API keys or ask the user to paste keys into chat.
- Defensive cybersecurity and authorized testing only. No malware or offensive intrusion capabilities.

## 4. Completed milestones on main

### A. Intent-aware conversation routing
Commit: `8ae5d7f8ee8190cd3da5185f61bd7812a51d92d9`
- Added intent categories for greetings, ordinary conversation, questions, research, hypotheses, experiments, evidence analysis, verification, coding, and defensive cybersecurity.
- Ordinary chat remains conversational.
- Explicit research/scientific tasks can use structured workflows.
- Added tests.

### B. Plain chat composer and attachment pipeline
Commit: `68266c50fe169a876ae15e880267b7f5d2f5ae3b`
- Simplified composer to a plain message box with attachment, voice, and send controls.
- Removed forced research/hypothesis selectors from the chat composer.
- Added local attachment UI and server-side image/video/file validation and processing pipeline.
- Google Drive OAuth/Picker is NOT implemented; do not describe Drive upload as working.

### C. Workspace persistence and notifications
Commit: `f8e39c0c585b9eb569150cade987526df7684033`
- Added workspace persistence through localStorage.
- Added toast notifications.
- Refined attachment handling.

### D. FreeModel default/advanced key routing
PR #4 merged into main.
Commit: `ab984666de896f5a239320ccd309a9918f0a7183`
PR: https://github.com/Debrajdutta-Developer/Ghost-AI/pull/4
- Added separate server-side configuration for `FREEMODEL_DEFAULT_API_KEY` and `FREEMODEL_ADVANCED_API_KEY`.
- Default requests use the default key; complex research/experiment/evidence/verification tasks can route to the advanced key.
- Default model configured in code as `gpt-6-luna`; advanced model as `gpt-6.2-astra`, subject to provider model-ID availability.
- Legacy `FREEMODEL_API_KEY` fallback retained for compatibility.
- Model availability cache uses a SHA-256 fingerprint of the selected key.
- Pre-merge PR checks were reported green in the previous session. A fresh combined-status lookup for this commit returned no status entries; this is not evidence of a passing CI run. Verify workflow runs/checks directly before treating CI as green.
- User has two FreeModel keys, but has not yet configured the default key. Previously pasted key should be considered exposed and rotated/revoked. Never copy secrets into this file or GitHub.

## 5. Agreed long-term architecture direction

Build capability modules around a central orchestrator rather than a collection of disconnected chatbots. The architecture must implement the three intelligence layers above, with Scientific and Engineering capabilities broadly available and Controlled Security capabilities guarded by server-side authorization:
1. Research Agent
2. Discovery / Hypothesis Agent
3. Experiment and Evidence Agent
4. Development / Coding Agent
5. Design Agent
6. Defensive Cybersecurity Agent
7. Verification / Quality Agent

Shared services:
- Intent and task planner.
- Provider/model router with fallback and budget/rate awareness.
- Knowledge base with source metadata and citations.
- Project memory and durable task state.
- Tool registry with permission boundaries.
- Evaluation/benchmark harness.
- Audit trail and human approval gates.

These are target capabilities, not claims that all agents already exist. Prefer one model with specialized prompts/tools initially; add separate models only when evaluations show a clear benefit.

## 6. Roadmap (proposed order)

- [x] Intent-aware conversational routing.
- [x] Plain chat composer and attachment pipeline (Drive integration remains pending).
- [x] Separate FreeModel default/advanced key routing in code.
- [ ] Verify latest main CI and inspect current AI Studio workspace against main.
- [ ] Configure both FreeModel keys in the actual runtime secret manager used by the user; no Render/Vercel assumptions.
- [ ] Test default and advanced routing with safe test cases and verify provider status.
- [ ] Audit and correct stale documentation (README currently contains older single-key and Render deployment instructions; confirm actual runtime before changing deployment docs).
- [ ] Build the central multi-agent orchestrator with explicit tool permissions and test coverage, aligned to Scientific, Engineering, and Controlled Security Intelligence.
- [ ] Add project memory / continuity records and structured knowledge retrieval.
- [ ] Build research source retrieval and evidence provenance.
- [ ] Add hypothesis, experiment, and verification workflow.
- [ ] Add development and design tool integrations.
- [ ] Add defensive cybersecurity workflows and safe lab boundaries.
- [ ] Establish benchmark suite and Hybrid Autonomous Evolution workflow with sandboxing, rollback, and human approval gates.
- [ ] Evaluate a small open-weight model and prepare a curated fine-tuning dataset only after sufficient high-quality examples exist.

## 7. Immediate next task

Do not deploy to Render or Vercel. The user is currently working in Google AI Studio and its usage limit may not yet have reset.

Next:
1. Treat the Frontier Research Intelligence vision and three-layer model recorded above as the official GHOST AI product direction; do not create or refer to a separate NEXUS project for this scope.
2. Re-check GitHub main CI for commit `ab984666de896f5a239320ccd309a9918f0a7183`.
2. When Google AI Studio quota resets, ask its coding agent to sync main and report workspace differences before editing.
4. Verify the two-key routing implementation and runtime configuration without exposing secrets.
5. Then select the next bounded implementation task: central orchestrator design and minimal tested foundation.

## 8. Session hand-off protocol (mandatory)

At the beginning of each new session:
1. Read this file first.
2. Check the latest main commit and open PRs.
3. Compare the live repository against this record.
4. Tell the user the exact current status and the next task; do not ask them to repeat known context.

After every completed task:
1. Update this file with date, task, changed files, commit/PR, test/CI evidence, and remaining issues.
2. Commit the log update to GitHub.
3. Report the exact commit and link to the user.
4. If a task is incomplete or tests fail, record it as incomplete; never mark it done.

Keep this file concise but accurate. This is the source of continuity for project work, not a substitute for inspecting the actual repository.

## 9. Adaptive persona behavior (newly clarified)

The user has explicitly confirmed that the **existing chat interface must remain exactly as it is**. Do not redesign or add visible persona controls.

- Keep the current chat screen, composer, attachment control, voice control, and send control unchanged.
- Persona selection is automatic and task-driven in the backend/orchestrator. The user simply writes or speaks naturally; GHOST AI infers the appropriate working style and capability route.
- Examples: ordinary conversation -> conversational mode; learning/explanations -> professor/tutor mode; visual/product work -> designer mode; scientific inquiry -> researcher mode; programming -> developer mode; authorized defensive security -> cybersecurity research mode.
- This is one unified intelligence core with adaptive operating modes, not separate chatbots.
- No persona dropdown, tabs, selector, mode buttons, or extra UI elements unless the user later explicitly requests them.
- Do not implement a romantic/girlfriend persona. A warm, supportive conversational style may be used without simulating a romantic relationship.
- Persona inference must not grant permissions. Capability/tool access remains governed by the central orchestrator's server-side authorization, least privilege, audit logging, and human approval gates. In particular, cybersecurity mode remains defensive and authorized only.
- If intent is ambiguous, ask a concise clarifying question or stay in the ordinary conversational mode rather than silently invoking a high-impact capability.

## 10. Adaptive persona and restricted cybersecurity access

Architecture specification added:
- `docs/architecture/ADAPTIVE_PERSONA_AND_CYBERSECURITY_ACCESS.md`
- Commit: `b9a0844aa873e150b8fd5f0b85b2b587ba189c59`

User confirmed the current chat interface must remain exactly unchanged. Persona selection is automatic and task-driven on the server; no visible persona selector, tabs, dropdown, or composer changes.

Target personas: Conversational, Professor/Tutor, Designer, Researcher, Developer, and Cybersecurity Research. One unified intelligence core; persona routing does not grant permissions.

The user states that the project is subject to a confidential institutional mandate and that cybersecurity access must be exclusive to the authorized institution. Do not publish the institution's name, personnel names, identifying documents, contact details, or identifying metadata. The mandate has not been independently verified.

Cybersecurity access design is deny-by-default and institution-restricted: trusted identity provider, verified organization/tenant membership, server-side authorization grants and per-tool checks, least privilege, audit logs, revocation, human approval for consequential actions, and isolated defensive research environments. Public/ordinary users must not gain access by asking for the persona or spoofing a client flag. Keep the chat UI unchanged.

Implementation status: architecture specification only. The persona router, identity integration, protected endpoints, and authorization tests have NOT yet been implemented. Next implementation sequence is listed in the architecture document. Do not enable institutional access until authorization evidence and identity-provider details are independently validated.


## 11. Independent learning and distributed training architecture

Architecture specification added:
- `docs/architecture/INDEPENDENT_LEARNING_AND_DISTRIBUTED_TRAINING.md`
- Initial architecture document commit: `184fa77b08d670fb8df26aee1e750b9a4ded645e`
- Confidentiality redaction in the existing access specification: `bfdcf1dfa8e361a94bc20c6b24a7f5b906757777`, final cleanup `478dff67c64738be3c554b74fc2bf2cdbac3a6c6`

The target learning loop is: optional external teacher consultation -> provenance-aware candidate answers -> verification and human curation -> permission-compliant versioned dataset -> isolated student-model training -> frozen benchmark and safety evaluation -> human-approved release with rollback.

Long-term target: GHOST-owned model weights, training pipeline, evaluation, inference, and hosting. External AI services are optional teachers during transition, not a permanent runtime requirement.

Distributed compute is a future staged capability. A network of thousands of devices is a capacity target, not a performance guarantee. Workers must explicitly opt in, authenticate, run signed bounded jobs in isolation, have resource limits and revocation, and never receive arbitrary code or private user data. Select data-parallel, asynchronous, or federated learning based on actual hardware, data locality, and network conditions.

Training safeguards: user conversations are excluded by default; explicit permission and retention/deletion rules are required. Teacher answers are untrusted candidates, not ground truth. No self-approval, self-granted permissions, or autonomous production release.

Implementation status: specification only. No teacher-learning pipeline, dataset curator, training orchestrator, worker network, owned model training, or independent inference hosting is claimed as implemented. The next bounded engineering task is a local learning prototype after repository and runtime inspection. The existing chat UI must remain unchanged.


## 12. Local learning prototype (new)

Implementation added under `ghost-ai/`:
- `src/ghost_ai/learning/model.py`: standard-library multinomial Naive Bayes classifier, JSONL loading, provenance-aware curation, train/validation/test split enforcement, held-out evaluation, and model artifact save/load.
- `src/ghost_ai/learning/cli.py`: local train/evaluate command.
- `data/synthetic_learning.jsonl`: small synthetic authored dataset; no user conversations or external teacher outputs.
- `tests/test_learning_model.py`: tests for consent/rights/review filtering, duplicate IDs, training, prediction, serialization, split enforcement, and evaluation.
- `docs/local-learning-prototype.md` and updated `README.md`: setup, limits, and reproducibility notes.
- `.github/workflows/ci.yml`: added Python 3.12 test and prototype-training job.

Implementation commits:
- Core module: `4cc3456dfff12f17023acb48c9f18486921f5fcd`
- Dataset: `53c27675d40b445ce15f6d945514e5f1527c030d`
- Tests: `5cd0926c8f08dc278b7f3f023f728002314c745b`
- CI job: `1f48d55ba4e1666cd8ec7566a2602b2d13e394d3`

Current verification status at time of update: GitHub Actions run `46352340035` was observed in progress; do not mark Python or Node CI as passing until the run reaches a successful conclusion. The prototype is a small task-category classifier, not a generative language model, and it is not connected to the chat UI or any teacher API. No distributed workers are implemented.

## 13. Autonomous engineering batch — orchestration and learning safety foundations (2026-11-30)

Implemented directly on main without waiting for Google AI Studio quota:

- Centralized deterministic model routing in `src/lib/ai/model-routing.ts`.
- Server now consumes the centralized route while preserving the existing chat UI.
- Added routing tests for default, advanced, and verification paths.
- Added dependency-free dataset/model registry metadata in `ghost-ai/src/ghost_ai/learning/registry.py`.
- Added registry tests for manifest/artifact hashes and candidate-only release status.
- Added bounded distributed-worker protocol in `ghost-ai/src/ghost_ai/learning/worker_protocol.py`.
- Added worker validation tests for enrollment, job kind, CPU/memory limits, and sandbox-relative outputs.
- Added architecture documentation covering 12 phases and distributed-worker boundaries.

Important: these changes do not train a generative model, do not deploy a model, and do not execute remote worker jobs. The registry and worker protocol are foundations only.

Relevant commits:
- `33a4b593bfa4d86809c1430b09f3f30166252edc` — model routing
- `cfcad69259c21e694d6bacb892e25e4b18a94426` — server integration
- `9778550ef978ca3d0a630e05d6a1aa508808c4b2` — registry
- `94f810c755f1b9e43340ceea6cf9e1f1e22454f8` — worker protocol
- `5107ec1abd86d01585163f817e8ce5892774a4d8` — phase documentation

Verification: GitHub Actions must be checked after the final batch commit; local execution is not available through the GitHub connector. Do not call the batch green until CI succeeds.

## 14. Autonomous learning-pipeline batch (2026-11-30)

Implemented directly on main:
- Added provider-neutral teacher candidate schema with provider/model/task/prompt/answer/citation/provenance/consent/rights metadata.
- Added normalized duplicate detection and disagreement tracking; disagreements remain human-review cases.
- Added rights/consent/provenance-gated export into the existing DatasetRecord format.
- Added deterministic benchmark reporting with an explicit accuracy threshold while retaining candidate-only release status.
- Added tests covering pending review, duplicates, disagreement routing, rights-gated export, and candidate-only benchmarking.
- Added the teacher-candidate-pipeline documentation covering the safety boundary.

No external provider is called by this pipeline. No hidden reasoning is extracted. No private data is scraped. No arbitrary provider-supplied code is executed. Human approval remains mandatory before training records and model candidates can progress.

Latest main commit observed before this state update: 8b9fe3d58d781979bac01bb9b4626578c89458e2.
Verification note: GitHub Actions returned no workflow runs for that latest commit at the time of inspection, so CI is NOT verified green. The newly added tests remain unverified by GitHub CI until a run is observed.


## 15. End-to-end local candidate pipeline batch (2026-11-30)

Implemented directly on main:
- Extended `ghost-ai/src/ghost_ai/learning/cli.py` with a `pipeline` command.
- The pipeline builds a curated dataset manifest, trains the small Naive Bayes student candidate, benchmarks held-out validation/test data, computes artifact and manifest hashes, writes registry metadata, and keeps the candidate explicitly `candidate_only`.
- The pipeline also trains the existing tiny neural experiment and records its artifact/held-out metrics without promoting or registering it as production-ready.
- Added an end-to-end registry linkage test proving the benchmark artifact hash matches the registry candidate hash and that human release remains required.
- Updated `.github/workflows/ci.yml` to run the full pipeline and upload non-sensitive synthetic candidate reports as CI artifacts.
- No production deployment, remote worker execution, hidden-reasoning extraction, private scraping, or automatic release was added.

Relevant commits:
- `81ea4d86c987e1ca6fbfca5f546b02c98f4d87aa` — candidate pipeline CLI
- `e1dff05284aa9572d1bccb8f65a4262f957f6ad6` — pipeline registry linkage test
- `6b4214407def277bd0501a85af2b5f8a66ef728b` — CI pipeline and artifact upload

Verification: the GitHub connector returned no workflow runs for commit `6b4214407def277bd0501a85af2b5f8a66ef728b` at inspection time. Therefore CI is NOT marked green. The pipeline is implemented but its GitHub-hosted execution remains unverified.


## 16. Teacher review CLI and ingestion hardening (2026-11-30)

Implemented directly on main:
- Added strict teacher-candidate JSONL loading with required-field validation, actual boolean enforcement for consent/rights/provenance, and duplicate candidate-ID rejection.
- Added `teacher-review` CLI command to generate a review queue with duplicate/disagreement reports. It never grants approval.
- Added `teacher-export` CLI command. It exports only candidates explicitly marked approved and still passing consent, rights, and provenance gates. Label and dataset split are explicit human inputs.
- Review queue now preserves prior explicit human approval/rejection states while overriding them when permission/provenance checks fail.
- Added tests for string-boolean rejection, duplicate IDs, approved-only CLI export, and preservation of human decisions.
- Documented the review/export CLI workflow and approval responsibilities.

Commits:
- `bda19d01` — strict teacher metadata and JSONL loader
- `afad7524` — teacher review/export CLI
- `da598898` — ingestion and export gate tests
- `680497cc` — preserve explicit human review decisions
- `b0dd3a3d` — approval persistence test
- `ba8e1053` — CLI workflow documentation

Verification: GitHub Actions returned no workflow runs for the latest inspected code commit at inspection time. CI remains unverified, not green. No external teacher API is called and no data is automatically approved.


## 17. Adaptive orchestrator foundation (2026-11-30)

Implemented directly on main:
- Added `src/lib/ai/orchestrator.ts` with automatic server-side persona selection for conversation, professor/tutor, designer, researcher, developer, and cybersecurity research.
- Added a separate capability decision. Persona inference does not grant permission. Cybersecurity-related keywords take precedence over coding/general personas so those requests cannot silently route through ordinary capabilities.
- The API now denies cybersecurity-related requests and cybersecurity-domain requests by default. No such request is sent to the AI provider.
- Client-supplied authorization-looking fields, references, and tenant claims are not read as trusted identity.
- Added persona metadata to the provider request contract; no chat UI controls were added.
- Added tests for persona selection, generic cybersecurity keyword bypass attempts, client spoofing, expired/revoked/inactive/wrong-scope grants, and API-level deny-by-default behavior.
- Added the orchestrator and model-routing tests to the normal `npm test` command.
- Updated the access architecture document to describe the actual implementation boundary.

Relevant commits:
- `a24d3fcaeb4c484154f3bd6412415f188c96e821` — orchestrator foundation
- `a28556e66e5247eb27202677a0d0c460c5721517` — orchestrator tests
- `f37a3079b61dce75e85542cabecaf105e1f87724` — provider persona metadata
- `53776427fc074d5b8f0ce9e4cc37d66c18d104d2` — API enforcement
- `b71e7fa05c2055913f60211eb09546df2ba957ec` — API denial tests
- `0351a8820ad1a7c9c0bdccc95893248b92454c2e` — cybersecurity keyword gate correction
- `c9ad62aa646c714491a26fb7f386b6a6cde3d553` — test script integration
- `eb32b7309eff027be28147e796094d06baee9d37` — architecture status update
- `c65bc89348631b88d333e639f000001a69343436` — cybersecurity keyword persona precedence
- `af8ea7f1420aacc4d38ae8dbb2f95dfc26f2f1b0` — forward persona metadata to provider

Verification: no local test execution was performed through the GitHub connector. GitHub Actions status must be checked for the latest commit before claiming CI is green. Institutional identity-provider integration, tenant allowlisting, per-tool authorization, audit logging, revocation service, and security review remain incomplete. Until those are implemented and reviewed, cybersecurity access stays disabled for every API caller.


Follow-up correction: commit `c65bc89348631b88d333e639f000001a69343436` makes cybersecurity-related keywords take precedence over coding and general persona selection. The corresponding capability remains denied without trusted server-side authorization.


Provider-boundary integration follow-up: `af8ea7f1420aacc4d38ae8dbb2f95dfc26f2f1b0` explicitly forwards the server-selected persona in each provider request. This remains internal metadata; no client-side persona selector was added.


## 18. Institutional identity integration foundation (2026-11-30)

Implemented directly on main:
- Added optional server-only RFC 7662 OAuth 2.0 token introspection configuration. Partial configuration is rejected at startup; HTTPS is mandatory.
- Added an institutional authorization adapter that validates active status, exact issuer, audience, subject, issue time, expiry, maximum one-hour token lifetime, tenant ID against a server-side allowlist, and the required `ghost:cybersecurity:read` scope.
- Introspection is performed on every protected request with no token cache. Inactive/revoked tokens and all IdP failures deny access.
- Wired the adapter into the protected AI analysis route. A successful grant is passed to the orchestrator as a server-created trusted principal. Client-supplied identity fields are never used.
- Added structured access decision events with HMAC-SHA-256 pseudonymized subject and tenant identifiers. An audit sink failure denies access.
- Added a bounded introspection response parser and HTTPS-only endpoint validation.
- Added tests for incomplete configuration, token validation, inactive/expired tokens, issuer/audience mismatch, tenant rejection, missing scope, IdP outage, oversized response, audit privacy, audit sink failure, and API-level tenant enforcement.
- Added placeholder-only environment documentation. No real institution, tenant, identity-provider endpoint, or credential was added to the public repository.

Relevant commits:
- `306a8c8c6ec404d092315fd13498468d0651adf9` — institutional auth environment configuration
- `192b4c251894ff8e22b5c4bb9a5b2959a5780e72` — RFC 7662 authorization adapter
- `81aa8baac46c5af6c2cdef2cca5ce7e18f0cb06e` — protected API integration
- `7f72a3efac52b3792113ff75870c1f9e036c7de2` — config tests
- `514b23973d116d6d053a536dc49652f54d2105f4` — authorization adapter tests
- `015046d68925b0584e00cedfa1617211de301ef7` — injectable IdP/audit adapters for tests
- `ce116ecda822ae422e595acf68f8b23ee7fcae46` — API tenant enforcement tests
- `558d729fc5895f04c93fa0cf59d3222c34200f3b` — include auth tests in npm test
- `0801b1c5ed04f6ace778906e3e1d9ef7441a94a4` — fix escaped newlines in integration files
- `53edfc4434aaa94958ff38109855e0327b27b506` — fix escaped newlines in API tests
- `7a37156555e197b46afe891ec7377e6c0ed10fb0` — bounded response and audit hardening
- `2e3e3de551ba920e3079489ed9fa147914f952a8` — placeholder-only environment docs
- `bde4fa576955015236ce3d14c862d3c79693a2be` — audit privacy and failure tests
- `25c7505307b72248e8f479d319e985d079a68758` — architecture documentation

Important remaining gates:
- The real institutional identity provider and approved tenant IDs have NOT been configured or independently validated.
- The current implementation requires an external HTTPS audit endpoint and bearer credential before institutional authorization can be enabled. No real audit endpoint is configured; the service's durability and retention guarantees still require independent review.
- No consequential security execution tools are exposed. Human approval gates for such tools are not implemented.
- The adapter protects the current AI analysis route; every future protected tool/route must receive the same server-side authorization enforcement.
- Independent security review is still required.
- No local test run was performed through the GitHub connector. CI must be checked before claiming tests or build pass.

Operational state: without the complete server-only identity configuration, cybersecurity requests remain denied. Do not populate the example variables with guessed or publicly committed identity details.


Additional hardening after the section 18 baseline:
- `da0e5c681ad0e22c0f7534659628c38aa9eb60a9` — wired injectable IdP and audit adapters into the route.
- `7a37156555e197b46afe891ec7377e6c0ed10fb0` — pseudonymized audit IDs, bounded IdP response parsing, and fail-closed audit behavior.
- `825de299750c8a59845141815bdac292056b84fc` — API test helper supports injected identity/audit adapters.
- `fe22c63d08d98d678981e821943f3c92c432b20a` — preserve cybersecurity intent/domain through provider routing.
- `75bc0b3b938a7911445be02a157529de43d4bbf9` — assert restricted intent/persona at provider boundary.
- `cb12dbba64d3ee9c1e1eb7837ddb3b41f815bd48` — enforce HTTPS issuer and safer IdP URL parsing.
- `74f0a3089b9c40c96461f97b2a636f3954dc6078` — add configuration validation tests for IdP URLs.

Verification note: no local test execution was performed. The GitHub combined status endpoint returned no status entries for the checked commit at the time of inspection. Do not mark CI green until an actual workflow run and its job results are visible.


External audit acknowledgement hardening:
- `6daba567dc1624a007fb6dd4e87ae3d9c21143d5` — require audit endpoint and credential in the complete institutional configuration.
- `4afc271479d468315cc9115b2e44e69b939cb809` — deliver access events to the external audit service and deny if it does not acknowledge.
- `57227a7e0d8e94d58c59892456e945b07c75f05d` — make audit delivery injectable for tests.
- `077175a2fb12a13052b3bbca8ef6690fcf64f4ec` — wire external audit delivery into the API.
- `b1213c863257e3e92bd5a24c1b4af339e84244f8` — test audit delivery and failure denial.
- `6a3041793b6571df205e708d9c5f3c16a20fdf3e` — document audit endpoint placeholders.
- `dc127310f5ad870016a1edc5e78f0c7b5fcf7810` — document mandatory external audit acknowledgement.
- `32c89bc0b8559235d5e5ecf1b2b93b5fa313715e` — clarify server-only config test.

The application will only enable institutional authorization when both the IdP introspection settings and external audit endpoint settings are complete. A successful IdP response alone is insufficient; the audit endpoint must return 2xx before access is granted. The external audit service itself has not been configured or independently assessed.


Final access-enablement guard hardening:
- `6daba567dc1624a007fb6dd4e87ae3d9c21143d5` — external audit URL and token required before enabling the institutional auth adapter.
- `4afc271479d468315cc9115b2e44e69b939cb809` — external audit acknowledgement required before allowing a request.
- `57227a7e0d8e94d58c59892456e945b07c75f05d` — injectable audit fetch for deterministic tests.
- `077175a2fb12a13052b3bbca8ef6690fcf64f4ec` — wire audit delivery into API dependencies.
- `b1213c863257e3e92bd5a24c1b4af339e84244f8` — test external audit success and failure.
- `346c1295bbfda8f0d5e2b4aee1ee86daad0a13c1` — reject example.invalid endpoints and sample tenant/client placeholders.
- `a7eb38d9068b6538db5e3ec11ceb82ae680f98dc` — test placeholder values cannot activate access.
- `6c0c4563cb52ff5c27f5eefc4af8bb4700ec7b2b` — switch audit pseudonyms to keyed HMAC-SHA-256.
- `666ff636f209d5ee273d022d21962683fe59cedf` — update architecture security documentation.

The implementation still does not configure any real identity provider, approved tenant, or audit service. All example values are placeholders and protected access remains disabled until real server-side settings are supplied and independently validated. Even after configuration, the external audit service's durable retention guarantees and the overall authorization flow require security review.


## 19. Human approval and audit-chain foundation (2026-11-30)

Implemented directly on main:
- Added a server-side approval state machine with versioned records, tenant binding, requester identity, action, justification, canonical payload SHA-256, creation/expiry, reviewer, decision reason, and policy version.
- Added reviewer separation-of-duties checks: verified active principal, same tenant, dedicated `ghost:approval:review` scope, and no self-approval.
- Added pending -> approved/rejected/expired, approved -> revoked, and approved -> consumed transitions.
- Consumption is bound to the original requester, exact action and exact canonical payload hash; compare-and-swap repository transitions prevent stale-version updates and replay.
- Added append-only hash-chained audit events in the reference adapter, including chain verification and tamper detection.
- Added a trusted-principal adapter that carries server-introspected scopes into the approval policy boundary.
- Added tests for untrusted identities, missing reviewer scope, self-approval, cross-tenant decisions, expiry, payload substitution, one-time consumption, revocation, and audit-chain tampering.
- Added production storage requirements and explicit integration boundaries in `docs/architecture/HUMAN_APPROVAL_AND_DURABLE_AUDIT.md`.

Relevant commits:
- `e921cb5b` — approval engine and repository contract
- `e45424a0` — expose verified principal scopes
- `c6ac2b7f` — carry introspected scopes into trusted principal
- `0f352e41` — include approval tests in standard test command
- `351b5dfe` — approval security tests
- `26d35c4e` — durable audit and approval architecture
- `e962bbde` — trusted principal adapter and canonical payload binding
- `a17ce246` — reject unverified/revoked principals at adapter boundary

Important limitations:
- The in-memory repository is test-only and volatile. No PostgreSQL/Neon adapter, migration, durable audit table, immutable/WORM archive, or externally anchored chain head has been implemented.
- The engine is not wired to HTTP endpoints or any privileged action runner. No consequential cybersecurity action can be executed through this approval foundation.
- The production repository must implement atomic state transition + audit append in one database transaction. A future action runner must couple one-time approval consumption with the action's own idempotency/transaction boundary.
- Reviewer scope issuance, reviewer assignment, external audit retention, and independent security review remain external production gates.
- GitHub Actions status must be checked for the latest commit. Do not claim CI green until a workflow run and successful job results are observed.


## 20. Transactional PostgreSQL approval repository foundation (2026-11-30)

Implemented directly on main:
- Added `pg` runtime driver and TypeScript definitions.
- Added `PostgresApprovalRepository` implementing the approval repository contract.
- Request creation and its first audit event are committed in one transaction.
- State transitions lock the request row, compare the expected version, update state and append the audit event in one transaction. Stale versions return a conflict without appending.
- A transaction-scoped PostgreSQL advisory lock serializes global audit-chain appends across concurrent repository instances.
- Audit events are hash-chained using the same canonical SHA-256 helper as the in-memory reference implementation; the PostgreSQL adapter can verify the stored chain.
- Adapter validates event/request/tenant/version/payload binding before persistence.
- Added SQL migration `docs/migrations/001_human_approval.sql` with request constraints, indexes, unique event/version, and a trigger rejecting audit UPDATE/DELETE.
- Added optional server-only `GHOST_APPROVAL_DATABASE_URL` validation and a commented .env placeholder. TLS certificate verification is enforced in the adapter.
- Added tests for transactional create, locked compare-and-swap transition, stale-version rollback, database audit-chain verification and tamper detection, and database URL validation.

Relevant commits:
- `3cce2b44` — export canonical audit hashing
- `743722f3` — transactional PostgreSQL repository
- `fb6bf0ac` / `ddeed03a` — schema migration and expiration constraint correction
- `ccb5f18b` — PostgreSQL dependency and test wiring
- `6d939fa8` — repository transaction tests
- `2edcb634` — server-only database URL validation
- `d4814472` — persisted audit-chain verification
- `31a31bd2` — database URL config tests
- `27163793` — audit event binding validation
- `1971bde7` — persisted chain tamper test

Production gates still open:
- No real PostgreSQL/Neon credentials are configured and no database connection was attempted.
- The SQL migration has not been applied to any database.
- The runtime database role and restricted migration/owner role have not been created or independently verified.
- No independent WORM/immutable external chain-head anchor, backup/restore drill, or retention/alerting integration exists.
- Server startup does not auto-connect the database; no approval endpoints or privileged action runner are mounted.
- CI must be checked for the latest commit before reporting success.

- Added an explicit manual migration runner `scripts/migrate-approval-db.ts` and npm script `db:migrate:approval`; it uses TLS verification and a transaction, and is never invoked by server startup.


## 21. Server-side approval API integration (2026-11-30)

Implemented directly on main:
- Added an Express approval router with request creation, requester-only retrieval, reviewer decision, and reviewer revocation endpoints.
- Each route performs live server-side token introspection. Request/read routes require `ghost:cybersecurity:read`; decision/revocation routes require the separate `ghost:approval:review` scope.
- Extended the institutional authorization adapter to accept a route-specific required scope while preserving the existing cybersecurity scope as its default.
- Wired a bounded PostgreSQL pool into server startup only when `GHOST_APPROVAL_DATABASE_URL` is configured. TLS certificate verification is required. No migration is run automatically.
- The API returns 503 when persistent storage is not configured; it never falls back to volatile in-memory storage for HTTP operations.
- Added a test for fail-closed behavior without persistent storage and included it in the standard test command.
- Documented the endpoints and integration boundary.

Relevant commits:
- `2aed47f9` — approval API router
- `fd624d9e` — route-specific authorization scopes
- `696e4a61` — server dependency wiring
- `1b2b7382` — import cleanup
- `3e04d6cd` — fail-closed route test
- `940d3eb4` — test script integration
- `4293feaf` — architecture documentation

Remaining production gates:
- No live database connection or migration has been run.
- Database runtime role permissions, external immutable chain-head anchoring, backups, retention, monitoring and restore drills remain unverified.
- No approval-consumption endpoint or privileged action runner exists. Approval records cannot execute actions.
- Reviewer scope issuance and reviewer assignment must be configured and independently reviewed.
- Check GitHub Actions for the latest commit before claiming CI success.


## 22. CI repair and one-time approval consumption (2026-11-30)

- The failed CI run `46428475859` identified an incorrect import: `PostgresApprovalRepository` lives in `postgres-approval-repository.ts`, not `human-approval.ts`.
- Corrected the import and removed the volatile in-memory fallback from the HTTP approval router. HTTP endpoints now fail closed with 503 until a PostgreSQL pool is configured.
- Verified the corrected commit `334a19140434c322e7b04dfbbe74e90b73987c0a` with GitHub Actions run `46438420832`: TypeScript validation, unit/API tests, production build, Python tests and learning pipeline all passed.
- Added `POST /api/approvals/:id/consume`: it re-authenticates the original requester, binds consumption to exact action and canonical payload hash, enforces expiry and approved status, and uses the repository's atomic version transition to prevent replay.
- Consumption is explicitly a state transition only. The response says `execution: not_performed`; no privileged action or cybersecurity tool is invoked.
- Added fail-closed endpoint test and updated architecture documentation.

Latest follow-up commits:
- `5ed75475c4c951b7e2bb5c5083cd15559e75658e` — one-time consume endpoint
- `cb944ea7cb4b5a819913b9f04216a93e466a5dc7` — consume endpoint fail-closed test
- `cbaa250f3b5a2caa0ae8c026c9dd74ba19188976` — architecture documentation

The latest follow-up commits still require their own CI run. Live database configuration, migration, external audit anchoring and execution integration remain unconfigured/not implemented.


## 23. PostgreSQL privilege and transaction-failure hardening (2026-11-30)

- Expanded repository tests to verify that request creation rolls back if its audit insert fails, and that a state transition rolls back if audit append fails. These are deterministic database-client-double tests, not a live PostgreSQL integration run.
- Added a pre-transaction audit-event binding rejection test.
- Hardened the migration with a statement-level TRUNCATE rejection trigger in addition to UPDATE/DELETE protection.
- Added explicit privilege revocation from PUBLIC and least-privilege grants to a pre-provisioned NOLOGIN group role, `ghost_approval_runtime`. The migration intentionally does not create login roles or passwords.
- Corrected the architecture documentation to reflect the mounted approval API, optional PostgreSQL pool, and fail-closed behavior without persistent storage.
- Owners/superusers can still bypass triggers. External chain-head anchoring, privileged-DDL monitoring, live database integration, backup/restore and recovery validation remain open.

No real database was contacted and no migration was applied. No privileged action execution was enabled.


## 24. Live PostgreSQL CI integration foundation (2026-11-30)

- Added a dedicated GitHub Actions job using an ephemeral PostgreSQL 16 service.
- The CI job provisions a separate NOLOGIN runtime group role and a restricted login, applies the migration with the migration identity, and runs repository integration tests using the runtime login.
- The live integration test checks actual request persistence, audit-chain verification, concurrent version-checked transitions (exactly one competing transition succeeds), and database-enforced least-privilege permissions.
- Registered the integration test in the standard test command; it safely skips when the dedicated test database URL is absent.
- This tests the actual PostgreSQL engine in CI, but does not configure or touch any production database.

Production gates remain: no production migration, external chain-head anchoring, backup/restore drill, retention/alerting assessment or independent security review has been performed. No privileged action execution is enabled.


## 25. Loopback-only migration test transport (2026-11-30)

- Added a migration-runner exception for the ephemeral CI database only. Plaintext is accepted only when `NODE_ENV=test`, an explicit opt-in flag is set, and the parsed host is loopback.
- Production and all non-loopback migration connections continue to require certificate-verified TLS.
- The PostgreSQL CI job explicitly marks its service as a local test database; no production connection settings or secrets were added.


## 26. PostgreSQL integration validation and timestamp precision fix (2026-11-30)

- The first live PostgreSQL CI attempt confirmed the schema migration worked but caught a timestamp precision bug: the row mapper converted a PostgreSQL `Date` object through `String()`, which discarded milliseconds.
- Fixed row mapping to preserve native `Date` values and validate timestamp parsing.
- The migration runner now permits plaintext only for explicitly opted-in loopback test databases; all production/non-loopback migrations retain certificate-verified TLS.
- Verified GitHub Actions run `46441432243` for commit `3c043d616b512ece4df9fa85e9efd6da97bc3324`: TypeScript validation, unit/API tests, production build, Python learning pipeline, ephemeral PostgreSQL 16 migration, least-privilege checks, persistence, concurrent transition and audit-chain verification all passed.

This is CI validation against an ephemeral database, not production provisioning. No production database credentials were used, no production migration was run, and no privileged action execution was enabled.


## 27. External audit anchor adapter and backup/restore CI (2026-11-30)

- Added provider-neutral external audit-chain head publishing in `src/lib/security/audit-anchor.ts`. It reads only the latest sequence and event hash and publishes a minimal, idempotent HTTPS record; no user identifiers, tenant labels, request payloads or raw events are sent.
- The client rejects insecure/placeholder URLs, redirects, failed responses, malformed or mismatched acknowledgements, and oversized response bodies. Acknowledgement reads are bounded to 4 KiB.
- Added a manual operator command: `npm run db:anchor:approval-audit`. It requires server-side database URL, external HTTPS endpoint and bearer token. No automatic scheduler, real endpoint or secret is configured.
- Added configuration validation and unit tests for the anchor contract. The remote service must independently provide durable immutable retention and receipt storage; this repository does not claim to implement WORM storage.
- Extended PostgreSQL CI to create a custom-format backup, restore into a clean database, and rerun the repository integration suite using the restricted runtime login.
- CI backup/restore validation is a logical disposable-database test, not a production disaster-recovery exercise. PITR, off-site encrypted backups, retention, RTO/RPO and recovery drills remain open.
- No production database was contacted, no real external audit head was published, and no privileged action execution was enabled.


## 28. Verify-before-anchor safeguard (2026-11-30)

- Hardened the manual anchor path so it verifies the entire persisted hash chain before publishing any head. A malformed sequence, broken predecessor link or event-hash mismatch blocks anchoring.
- Chain verification and head extraction occur in one ordered SQL read, avoiding a verify-then-read race between separate queries.
- Added tests for valid chain heads, empty logs and tampered chain rejection.
- Documented the external anchor service's required monotonic sequence policy: it must reject rollback to a lower sequence and conflicting hashes for an already anchored sequence.
- No external anchor provider is configured or called. Its independent durability and retention controls remain unverified.


## 29. Audit anchor and PostgreSQL restore CI verified (2026-11-30)

- Fixed two CI issues found during the first runs: duplicate anchor config declarations and incorrect token CR/LF validation. The token validator now checks only actual carriage-return and line-feed characters.
- The PostgreSQL restore step now uses PostgreSQL 16 client tools inside a matching container, avoiding a PostgreSQL 18 dump/restore setting unsupported by the PostgreSQL 16 service.
- Verified GitHub Actions run `46446097422` for commit `c42a8f3402a0ddd6557c35176ef0bb98089d99f0`: TypeScript validation, full unit/API suite, production build, Python learning suite, PostgreSQL 16 migration, runtime least-privilege checks, persistence, concurrent transition, audit-chain verification, custom-format backup, clean restore and post-restore integration tests all passed.
- External anchoring remains a manual operator command and requires a separately operated HTTPS anchor service. No real endpoint/token is configured, no real anchor was published, and no production database was contacted.
- The successful backup/restore test is limited to a disposable logical PostgreSQL restore; it is not a production PITR or disaster-recovery certification.


## 30. Approval database operational preflight (2026-12-01)

- Added `scripts/verify-approval-db.ts` and `npm run db:preflight:approval`.
- The preflight is read-only: it verifies both approval tables exist, checks the connected runtime identity's exact table privileges, and verifies the full persisted audit chain before reporting readiness.
- Runtime permissions required: request SELECT/INSERT/UPDATE with no DELETE; audit SELECT/INSERT with no UPDATE/DELETE/TRUNCATE.
- TLS certificate verification remains mandatory for non-test/non-loopback connections. Plaintext is available only to the explicitly marked ephemeral CI database.
- CI now runs the preflight before integration tests and again against the restored database.
- No production database was contacted and no real credentials were added.

Next production gates remain external anchor durability, backup retention/off-site policy, PITR/RTO/RPO validation, monitoring and independent security review.

## 33. Audit-anchor monitoring and sequence-gap correction (2026-12-01)
- Corrected predecessor validation to allow legitimate PostgreSQL sequence gaps while still requiring the actual previous persisted event.
- Added a bounded failure classifier and structured, secret-free CLI failure events for log-based monitoring.
- Added regression coverage and included monitoring tests in the main test command.
- Documented that protocol acknowledgement is not cryptographic receipt authenticity or proof of immutable retention; production provider verification remains an external acceptance gate.

## 32. External audit-anchor continuity hardening (2026-12-01)
- Added verified predecessor context to the audit-anchor publication contract.
- Anchor requests now carry previousSequence and previousHeadHash so the remote service can enforce monotonic continuity and reject conflicting history.
- Anchor acknowledgements now validate the exact predecessor and a server-provided ISO timestamp in addition to sequence/head/receipt identity.
- Updated the anchoring script, tests and recovery/monitoring runbook; no real provider or credentials were added.

## 31. Recovery and monitoring runbook (2026-12-01)

- Added `docs/operations/APPROVAL_RECOVERY_AND_MONITORING.md`.
- Documented production RPO/RTO ownership, backup retention, off-site backup, encryption/key separation, restore verification, PITR drills, external anchor monitoring, audit-chain integrity alerts, privilege/DDL monitoring, operational credential separation, incident-response boundaries and a pre-production acceptance checklist.
- Production RPO/RTO and retention values are intentionally not invented in repository documentation; they must be approved against the real infrastructure.
- The runbook explicitly distinguishes CI logical backup/restore evidence from production disaster-recovery certification.

Commit: `741ab171daec9e2d92e8fcec53da6c04d664d5ea`.


## 32. Cryptographic external anchor receipt verification (2026-12-01)

- External anchor acknowledgements now carry a key ID and Ed25519 signature.
- The anchoring CLI requires an independently pinned public key and exact key ID, then verifies a canonical payload covering protocol version, sequence/head, predecessor, receipt ID and canonical UTC timestamp.
- Added a generated-key regression test for valid signatures, wrong key IDs and tampered payloads.
- Receipt signatures establish possession of the pinned signing key only; they do not prove WORM retention or operational trustworthiness.
- No real provider, signing key, or production credentials are configured. Provider interoperability, key custody/rotation and retention guarantees remain production acceptance requirements.
- CI status for this commit has not yet been confirmed.


## 34. Backup artifact integrity and independent security review checklist (2026-12-01)

- Extended the disposable PostgreSQL CI backup/restore job to require a non-empty custom-format archive, parse its PostgreSQL 16 table of contents, record a SHA-256 checksum and verify the checksum immediately before restore.
- Restore continues into a fresh database with fail-on-error semantics, followed by restricted-role preflight and repository integration tests.
- Expanded the recovery runbook with explicit evidence boundaries: archive/checksum checks do not establish independent signatures, off-site durability, encryption, retention, PITR, RPO or RTO.
- Added an independent security-review checklist covering identity, authorization, approval state machine, least privilege, audit integrity, external anchor, recovery, monitoring and reviewer sign-off.
- No production database, backup provider, PITR service or credentials were contacted/configured. No claim of independent review or production recovery certification is made.


## 35. CI failure corrections after receipt-signature work (2026-12-01)

- Inspected failed GitHub Actions logs rather than treating the earlier run as a generic CI outage.
- Corrected audit-anchor test fixtures: predecessor hashes must be valid lowercase hexadecimal hashes; placeholder p characters were invalid under the production validator.
- Corrected the PostgreSQL CI preflight to connect using the restricted runtime login rather than the migration/superuser identity. The prior setup correctly exposed that a superuser necessarily fails least-privilege assertions.
- Re-ran CI automatically through pushes. The latest workflow must be checked before claiming green.


## 2026-12-01 — CI green and independent-review preparation

- Latest verified CI run before the documentation-only review-packet commits: run #329, commit `bd634388401be81e9a536a4ede61fd776fa6d438`, all three jobs succeeded.
- Verified jobs: TypeScript validation + unit/API tests + production build; Python learning pipeline; PostgreSQL 16 restricted-role integration + logical backup/restore verification.
- Updated `docs/architecture/HUMAN_APPROVAL_AND_DURABLE_AUDIT.md` to remove stale statements that contradicted the implemented signed-anchor client and CI PostgreSQL backup/restore checks.
- Added `docs/security/INDEPENDENT_SECURITY_REVIEW_PACKET.md` with an evidence map, reviewer checklist, scope exclusions and explicit production-readiness limits.
- Documentation commits: `ff59cde0ad3fe015da6489fa9a65501c446fa131` (architecture status correction) and `2d82c6349070f944702bf1cda1077f594698ccf7` (review packet).
- The new documentation commits still require their own CI result. Do not reuse run #329 as evidence for those later commits.
- Production identity provider, production database, external anchor provider/signing key, WORM retention, production backups/PITR and approved RPO/RTO remain unconfigured/unverified. No independent review or certification has been performed.
- No privileged cybersecurity execution tools are enabled; approval consumption still records `execution: not_performed`.


## 2026-12-01 — Independent reviewer reproduction guide

- Added `docs/security/REVIEWER_REPRODUCTION_GUIDE.md` with exact-commit checkout instructions, required tool versions, TypeScript/unit/API/build commands, Python learning-pipeline commands, and a clearly bounded PostgreSQL 16 disposable-database reproduction path.
- The guide distinguishes ordinary unit tests from live PostgreSQL integration evidence; it directs reviewers to the dedicated CI job as the canonical ephemeral-database setup.
- Documented test-only loopback plaintext constraints, signed-anchor test limitations, evidence-retention expectations and explicit production-readiness exclusions.
- Linked the guide from the independent security review packet evidence map.
- Commits: `cc19bb9b7646454d9e59c7c0eb3047e3ea0ce11c` (guide), `2385f8fa54367743090649cd5f20cece9a74ac34` (review packet link).
- These documentation commits require their own CI validation. Do not reuse an earlier green run as evidence for these commits.
- No production database, identity provider, external anchor provider, signing key or credentials were used or configured. No independent review has been performed and no privileged cybersecurity execution is enabled.


## 2026-12-02 — First federated-learning experiment

Added a deterministic, dependency-free FedAvg simulation over synthetic non-IID client shards, a centralized baseline, held-out evaluation, approximate update/raw-data byte accounting, and tests. The experiment explicitly reports `cryptographic_privacy: false` and `research_simulation_only`; it is not an MPC/SMC implementation and makes no privacy guarantee. Method, limitations, and research gates are documented in `ghost-ai/docs/federated-learning-simulation.md`. CI validation is pending for the new commits.

## GHOST OS track (started 2026-12-02)

GHOST OS is a Linux-based ecosystem track, not a Linux replacement. The first phase keeps the upstream Linux kernel and standard user-space interfaces, then adds optional GHOST platform services. Architecture baseline files:
- `os/README.md`
- `os/ARCHITECTURE.md`
- `os/COMPATIBILITY.md`
- `os/ROADMAP.md`

Status: design baseline only. No bootable image, installer, custom kernel, desktop shell or platform daemon has been implemented. Next engineering milestone: choose a base distribution and desktop shell through a documented comparison, then implement a read-only system inspector and a deny-by-default capability API. Initial prototype must not modify bootloader, partitions, kernel or user data. The OS must remain usable offline and without GHOST AI. Do not claim universal Linux compatibility; compatibility must be tested and published per release.


## 2026-12-02 — GHOST AI research-engine priority reset

User priority: complete GHOST AI first; keep GHOST OS at design-only status and resume it one milestone at a time only after the AI application reaches its milestones. Consolidated prior product decisions and long-term capabilities in `docs/architecture/GHOST_AI_FRONTIER_RESEARCH_ROADMAP.md`.

Implemented in this increment:
- AI response contract now supports ordered `researchPlan`, `evidenceGaps` and `counterarguments` fields.
- Shared scientific instructions require problem decomposition, counter-hypothesis review, evidence gaps and explicit uncertainty.
- The model is explicitly prohibited from fabricating citations, claiming source retrieval that did not occur, or claiming experiments/proofs/discoveries were completed without recorded evidence.
- Defensive cybersecurity instructions remain restricted to authorized defensive analysis and remediation.
- Gemini structured response schema and FreeModel response mapping expose the new fields; provider test fixture asserts them.

CI was triggered by the code commits. Check the latest run before claiming success. This increment does not implement live source retrieval, sandbox execution, formal proof verification, durable research memory, or a trained generative model. The OS prototype/design track is not being advanced during the AI-first phase.


## 2026-12-10 — Cloud-Mesh Workers control-plane scaffold

- Added an isolated Cloudflare Workers + Hono entry point under `src/cloud-mesh/worker/`.
- Added minimal `/healthz`, fail-closed `/readyz`, and disabled task-write route. The Worker does not execute user code or build commands.
- Added exact-origin CORS handling, security response headers, no-store caching, generated request IDs, and sanitized error responses.
- Added tests for health, readiness blocking, disabled task writes, and exact-origin CORS. Worker tests are included in the main `npm test` suite.
- Added local Wrangler configuration with no production routes, bindings, secrets, or deployment target.
- Design and limitations: `docs/cloud-mesh/WORKER_CONTROL_PLANE.md`.
- This is a scaffold only. Better Auth, Neon, durable idempotency, OAuth vault, GitHub Actions verification, Pages deployment, and Drive backup remain unimplemented.
- No production Render configuration, Neon schema/data, secrets, or deployment were changed. CI must be checked for the exact latest branch head before claiming verification.


### Managed Auth proof-of-concept update — 2026-12-10

- Created isolated Neon branch `cloud-mesh-auth-poc` in project `Ghost-AI`; enabled Managed Better Auth on that branch only, with its own `neon_auth` schema.
- Confirmed the branch's public Auth base URL and JWKS endpoint; neither URL nor any server secret is committed as a deployment setting.
- Worker now validates EdDSA bearer JWTs using the branch's JWKS URL and issuer origin. Protected `/api/v1/*` routes reject unauthenticated requests; `GET /api/v1/me` returns only the verified subject ID.
- The Worker does not host Better Auth or store signing secrets. The browser will use Neon's managed client SDK.
- `/readyz` remains blocked until the Hyperdrive binding and durable task repository exist.
- Current code and tests are in PR #12; CI for the newest commit must be checked before reporting.
- No production Neon `main` changes, Render changes, secrets committed, or deployments.


### GitHub Actions evidence verifier — 2026-12-10

- Added a pure verifier for GitHub `workflow_run` webhooks: raw-body HMAC-SHA256 verification, expected repository/workflow/run/commit correlation, and success/push-event checks.
- Added independent GitHub Actions API verification for exact run ID, workflow ID, repository, event, conclusion, and head SHA.
- Added tests for valid and invalid signatures, mismatched SHA, failed/non-push runs, API mismatches, and API errors.
- This module is not yet connected to a webhook endpoint, expected-run database table, GitHub App token issuer, or deployment controller. A webhook cannot trigger deployment at this stage.


## 2026-12-10 — Encrypted durable OAuth state storage (PR #14)

- Corrected the Cloudflare vault keyring test: an absent versioned binding returns `null` (fail closed), while malformed key material and missing/unsupported active versions reject.
- Added migration `003_oauth_state_store.sql` with a digest-keyed OAuth pending-state table, RLS owner policy, expiry index, and narrowly scoped SECURITY DEFINER atomic consume function.
- Added `PostgresOAuthStateStore`. It stores only the SHA-256 state digest and envelope-encrypted PKCE verifier; encryption is bound to user, provider, and state digest. Callback consumption uses one atomic delete-returning operation, preventing replay under concurrent callbacks.
- Added PostgreSQL integration tests for concurrent one-time consumption and expiry. Registered migration 003 and added the test to CI.
- Security design: the consume function uses a fixed search path and accepts only a 43-character base64url digest. The OAuth table is RLS-enabled but not FORCE-RLS so the migration/function owner can execute the narrowly scoped definer operation; application inserts still use transaction-local owner identity and RLS.
- Documentation: `docs/cloud-mesh/OAUTH_STATE_STORE.md`.
- The store is not wired into Worker routes. Provider token exchange, refresh rotation, revocation, Hyperdrive/keyring runtime wiring, and end-to-end provider tests remain unfinished.
- No production Neon `main` migration, production secret provisioning, PR merge, or deployment occurred. CI must be checked against the latest branch head before claiming success.


## 2026-12-10 — GitHub OAuth provider adapter (PR #14)

- Added `src/cloud-mesh/providers/github-oauth.ts` for server-side GitHub authorization-code exchange with S256 PKCE, fixed GitHub token/API origins, HTTPS redirect validation, strict bearer response validation, scope parsing, and access/refresh expiry parsing.
- Added refresh-token rotation support. The adapter requires the replacement refresh token and fails closed if it is absent.
- Added fixed-origin GitHub account identity lookup and tests for exchange request shape, PKCE, unsafe redirects, provider errors, identity validation, and refresh rotation.
- Registered unit tests in the npm test scripts and added an explicit CI step.
- Documentation: `docs/cloud-mesh/GITHUB_OAUTH_ADAPTER.md`.
- This is a server-side provider adapter only. It is not wired into Worker routes, durable state consumption, provider-grant activation, or credential persistence yet.
- Refresh concurrency locking, atomic persistence of the rotated token pair, provider-side revocation, and provider end-to-end tests remain unfinished.
- No OAuth secrets were provisioned, no provider account was connected, no production database was changed, and no deployment or merge occurred.


## 2026-12-10 — GitHub OAuth Worker integration (PR #15)

- Added authenticated `POST /api/v1/providers/github/connect` and public `GET /oauth/github/callback` routes to the Cloud-Mesh Worker.
- The start route creates an owner-scoped pending grant and returns a GitHub authorization URL with S256 PKCE; callback state is consumed atomically before code exchange.
- Added migration 004 to bind each OAuth state to its exact pending provider grant through an owner-scoped composite foreign key; the atomic consume function now returns that grant ID.
- Callback validates the provider and exact Worker callback URI, exchanges the code using the server-only GitHub adapter, verifies the GitHub account identity, encrypts access/refresh tokens with the Cloudflare secret keyring, and activates only the grant bound to the consumed state.
- Browser responses contain account/grant metadata only; credential values are never returned or logged.
- Requested scope is limited to `read:user`; repository access remains out of scope for this OAuth App slice and should later use a narrowly permissioned GitHub App.
- Added PKCE grant-binding and Worker route access-boundary tests; migration runner now registers migration 004.
- Required non-production Worker bindings and remaining gaps are documented in `docs/cloud-mesh/GITHUB_OAUTH_WORKER_ROUTES.md`.
- Pending CI validation. This is not deployed. No production Neon migration, secrets, OAuth connection, merge, or deployment occurred.


## 2026-12-10 — GitHub OAuth disconnect and scope hardening (PR #15)

- Added authenticated `POST /api/v1/providers/github/:grantId/disconnect` with explicit confirmation and owner/provider checks.
- The disconnect route calls GitHub's fixed OAuth App grant-revocation endpoint before local revocation. If remote revocation fails, the local grant remains active so the user can retry rather than receiving a misleading success.
- Local revocation now deletes the grant's encrypted access/refresh credential rows in the same owner-scoped transaction.
- Added adapter tests for successful revocation, already-absent grants, and provider failures; added a Worker auth-boundary test.
- The callback now rejects a successful token exchange if the requested `read:user` scope was not actually granted.
- CI status must be checked against the latest PR head SHA before declaring this slice green.


## 2026-12-10 — GitHub OAuth refresh rotation (PR #15)

- Added migration 005 for provider account identity metadata and database-backed refresh lease columns.
- Migration 005 is repeatable and registered in the Cloud-Mesh migration runner.
- Provider grants now persist verified GitHub numeric account ID and login.
- Added a 90-second database lease acquired through a conditional UPDATE. Concurrent refresh requests cannot both acquire the same grant lease.
- Refresh completion locks the grant row, verifies lease ownership and expiry, then replaces encrypted access and rotated refresh credentials in one transaction and clears the lease.
- Added authenticated Worker refresh route; plaintext tokens stay server-side and failures release the lease for retry.
- Added PostgreSQL integration coverage for single-winner lease acquisition, atomic credential replacement, and persisted identity metadata.
- Added an authenticated route boundary test. CI validation is pending for the latest commit.


## 2026-12-10 — Cloud-Mesh OAuth, security gate, deployment and backup increment (PR #15)

- GitHub OAuth Worker routes now include authenticated connect, callback, refresh and explicit disconnect. GitHub access/refresh credentials remain encrypted in the server-side vault. Disconnect refreshes an expired access token if needed before remote grant revocation.
- Provider grants persist verified GitHub account ID/login. Migration 005 adds owner-scoped metadata and refresh lease fields. Refresh tokens remain usable after access-token expiry; access-token reads remain expiry-aware.
- Google Drive OAuth adapter and Worker routes added for S256 PKCE, offline consent, `drive.file` scope, callback, refresh, explicit remote disconnect and user-confirmed backup upload/update.
- Google Drive backup currently accepts a caller-supplied JSON snapshot up to 12 KB, rejects obvious credential-bearing key names, and stores one app-created Drive JSON file. It does not yet automatically export all app tables/files or implement restore/retention validation.
- GitHub App token issuer added. It mints short-lived installation tokens scoped to Actions:write and Contents:write, with in-memory caching.
- Security gate dispatch and webhook flow added: explicit authenticated approval, exact SHA verification, temporary branch at the exact commit, database-backed dispatch lease, durable expected-run record, raw-body webhook HMAC verification and independent GitHub Actions API verification.
- Migration 006 adds security-gate run records, owner RLS and narrow webhook correlation/verification functions.
- Added exact-SHA Gitleaks, Semgrep, OSV-Scanner, TypeScript, build and Python gate workflow.
- Added separate manual Cloudflare Pages deployment workflow. Build runs without Cloudflare credentials; a separate protected production job uploads the static artifact.
- Added separate manual Cloudflare Pages rollback workflow. It checks deployment UUID, production environment, successful deployment stage and exact commit SHA before invoking rollback.
- Added tests for OAuth adapters, PKCE provider parameters, route authentication, token rotation leases, GitHub App JWT issuance and security-gate correlation.
- Latest CI must be checked against the latest branch SHA before calling this increment green. Earlier runs failed during the security-gate migration because a dollar-quote delimiter was malformed; that migration was corrected and re-run is pending.
- PR #15 remains draft and unmerged. No GitHub App, Google OAuth application, webhook secret, Cloudflare secret, production environment approval rule, Worker deployment, Pages deployment, production Neon migration or production action was configured or performed.

### Remaining before production use

1. Complete latest CI and live PostgreSQL integration checks on the latest PR head.
2. Configure GitHub App, GitHub webhook, OAuth app credentials, Cloudflare Worker secrets, Hyperdrive and vault keys in a disposable environment.
3. Run GitHub and Google OAuth end-to-end tests against disposable provider applications.
4. Build an allowlisted server-side snapshot exporter, backup retention and restore validation.
5. Implement Cloudflare and Neon provider adapters.
6. Merge the reviewed PR chain only after explicit authorization; then configure protected production environment and perform a separately approved deployment.


### Latest verification — 2026-12-10

- Latest PR #15 head at this verification: `2a715f0fd3f979834b6b785e703f9eeb221acdb8`.
- GitHub Actions CI run `48503164592` completed with conclusion `success`: validate, PostgreSQL integration, Python learning and GPT candidate jobs all passed.
- Run URL: https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48503164592
- This CI run validates code and disposable PostgreSQL integration only. It does not prove that GitHub/Google OAuth applications, Cloudflare secrets, protected production environment, Worker runtime, Pages deployment or Drive backup are configured.


### Final verification update — 2026-12-10

- Latest PR #15 head: `135518c0db54b4d6cc0a14e879263d93b5bd47c4`.
- Latest GitHub Actions run: `48503400303` — completed `success` for all four jobs: validate, PostgreSQL integration, Python learning and GPT candidate.
- Run URL: https://github.com/Debrajdutta-Developer/Ghost-AI/actions/runs/48503400303
- PR #15 remains open, draft, unmerged and mergeable. Its base is PR #14's provider-vault branch.
- No production database, secrets, OAuth connections, Worker deployment, Pages deployment or rollback action was performed.
