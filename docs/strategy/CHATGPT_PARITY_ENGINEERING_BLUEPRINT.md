# GHOST AI — ChatGPT-Class Product Parity Engineering Blueprint

**Status:** architecture and implementation blueprint; not a claim of feature completion  
**Date:** 2026-12-14  
**Repository:** `Debrajdutta-Developer/Ghost-AI`  
**Baseline:** existing React/TypeScript/Vite/Express app, research intelligence modules, Gemini/FreeModel provider boundary, bounded public-source discovery, Cloud-Mesh foundations and provider adapters.

## 1. Scope and legal/technical boundary

This is a black-box product capability study based on publicly observable product behavior and public documentation. It is not extraction of ChatGPT source code, model weights, private prompts, private APIs, proprietary datasets, hidden reasoning, or internal infrastructure. GHOST AI must use original code, documented public interfaces, appropriately licensed data, and its own product decisions.

The goal is a first-class, independently engineered AI workspace with comparable user-facing capability classes—not a promise of exact model quality, identical behavior, or access to proprietary ChatGPT internals.

## 2. Baseline facts and constraints

The repository already contains substantial foundations:
- React, TypeScript, Vite and Express application.
- Server-only Gemini and FreeModel provider adapters, model routing and optional reviewer path.
- Research domain model for facts, hypotheses, evidence, experiments, verification and discovery claims.
- Bounded scholarly/general-reference discovery and opt-in allowlisted source retrieval.
- Cloud-Mesh capability registry, task/idempotency/audit foundations and code-level GitHub, Drive, Cloudflare and Neon read adapters.
- Integration directory foundation merged via PR #40 (merge commit `ac0e82300202fe475e346d7624d9f68c8eb5b029`).

Known gaps from the current implementation register:
- Gmail and Calendar application OAuth/API flows are not implemented.
- Render has no in-app provider adapter.
- Voice is not end-to-end verified.
- File/image/video ingestion is partial or unverified.
- User-controlled long-term memory and cross-device conversation sync are not verified.
- General user-facing plugin/MCP marketplace lifecycle is incomplete.
- Research orchestration, sandboxed experiments, student-model training and real federated learning are not production-complete.
- Cloud-Mesh production activation remains separately gated.

A passing CI run proves only the tested commit and test scope. It does not prove live OAuth, account authorization, production behavior, model quality or product parity.

## 3. Capability map

The following is the complete target capability inventory for this project. Each item must have a working implementation, test coverage, privacy/security behavior and an explicit status before being shown as available.

### A. Core assistant and conversation
- Text chat with streaming token delivery, stop generation, regenerate, edit/resubmit, retry and copy.
- Conversation create, rename, archive, delete, search, pin and history navigation.
- Persistent conversation storage with account ownership, retention policy, export and deletion.
- Multi-turn context selection, context-window budgeting, summarization and explicit context boundaries.
- Markdown, code blocks, tables, math, citations and safe rendering of untrusted output.
- Conversation branching or alternate responses where useful.
- Clear loading, cancellation, network failure, rate-limit and provider-outage states.
- Responsive desktop/mobile navigation and accessible keyboard/screen-reader behavior.

### B. Reasoning and task orchestration
- Intent detection and automatic routing among conversation, tutoring, research, coding, analysis and supported tool workflows.
- Task decomposition for complex requests; durable task state and resumability.
- Model selection by quality, latency, context capacity, privacy and cost.
- Optional independent review with explicit uncertainty; model agreement is never proof.
- Tool planning separated from tool authorization. A model proposing an action does not authorize it.
- User-visible progress and source/action traceability without exposing hidden chain-of-thought.
- Safe refusal, clarification and fallback paths.

### C. Search, browsing and research
- Fresh web search with query planning, source diversity, freshness and source-quality signals.
- Page retrieval, safe URL handling, bounded extraction and source provenance.
- Inline citations linked to exact source records; citation validation and unsupported-claim detection.
- Follow-up research, source comparison and synthesis.
- Scholarly search and the existing OpenAlex/Crossref/Wikipedia adapters.
- Retrieval evaluation dataset, regression tests, freshness tests and failure reporting.
- Search must distinguish discovery snippets from evidence; no fabricated citations.
- SSRF protection, host allowlists, DNS/IP validation, content-size limits, timeouts and untrusted-page prompt-injection defenses.

### D. Files, images and multimodal input
- Upload picker, drag/drop, progress, cancellation, retry and clear file limits.
- PDF, text, office documents, CSV/XLSX, images and supported audio/video processing.
- File parsing in isolated workers with MIME sniffing, decompression limits, malware scanning strategy and parser timeouts.
- Image question answering and visual understanding; OCR where appropriate.
- Audio transcription and video transcript/frame workflows with explicit limits.
- File references scoped to the user/project; retention, export and deletion.
- Google Drive picker/import only after least-privilege OAuth and owner consent.
- No claim of a file type being supported until an end-to-end test proves it.

### E. Voice
- Explicit microphone permission and visible recording state.
- Speech-to-text, turn detection, interruption/barge-in and text fallback.
- Text-to-speech with selectable voice settings if supported.
- Audio playback controls, mute, stop and error handling.
- Clear recording retention and processing disclosures; no recording without user action.
- Live voice and image/video features are separate capabilities and must not be conflated.

### F. Data analysis and coding
- Sandboxed Python execution for approved data analysis and plots.
- CSV/XLSX ingestion, schema inspection, data cleaning, statistics and reproducible outputs.
- Code writing, editing, explanation, test generation and debugging.
- Isolated execution with CPU/memory/time/network limits, no ambient secrets and artifact cleanup.
- GitHub repository browsing and proposed diffs; writes require explicit confirmation and exact repository/branch scope.
- Dependency and supply-chain checks for generated code.
- Never run untrusted code in the application server process.

### G. Projects and workspace
- Named projects with project-specific instructions, files and conversation grouping.
- Project knowledge retrieval with source citations and user-level isolation.
- Persistent project state and resumable work.
- Project sharing only with explicit access roles and revocation.
- Clear distinction between global preferences, project instructions and per-chat context.
- Workspace export and deletion.

### H. Memory and personalization
- User-visible memory summary and controls to review/correct/disable.
- Separate saved preferences from inferred conversation context.
- Project memory and global memory separation.
- Provenance and timestamps for memory facts; avoid sensitive inference.
- Forget/delete workflows that remove derived copies and respect retention requirements.
- Never train models on user conversations without explicit informed opt-in and a lawful data basis.
- Memory must be off or minimal by default until the full user-control lifecycle is verified.

### I. Tools, connectors and plugin ecosystem
- Capability registry with machine-readable schemas, descriptions, risk labels and scopes.
- Connect/disconnect, authorization renewal, scope review, revoke and health status.
- Per-tool consent and per-action approval for consequential writes.
- Read-only default; explicit confirmation for sending mail, editing calendar, pushing code, deploying, changing cloud resources or mutating databases.
- Gmail: mailbox search/read/draft/send scopes separated; sending requires final user confirmation.
- Calendar: event read/create/update/delete scopes separated; destructive changes require confirmation.
- GitHub: repository selection, read access, PR/diff review and gated writes.
- Google Drive: scoped file picker and app-created file access.
- Neon: project metadata and explicitly scoped database operations; never expose raw credentials.
- Cloudflare: scoped account/project controls and explicit deploy approval.
- Render: service/deploy/log capabilities only after a reviewed adapter and owner authorization.
- MCP: server registration, schema validation, tool allowlisting, timeout, audit and disconnect.
- Treat all connector content as untrusted input and defend against prompt injection.
- Connector UI must report actual connection state, not a decorative mock.

### J. Image and creative generation
- Image generation/editing as a provider-abstracted capability with user-visible limits and safety checks.
- Prompt, reference asset, output metadata and provenance tracking.
- Generated assets saved to user/project storage only with clear consent.
- Never imply a generated image is an uploaded/verified real-world photograph.
- Video generation is a distinct, optional capability; do not advertise until implemented and evaluated.

### K. Tasks, automations and notifications
- One-time and recurring user-authorized tasks.
- Schedule/timezone handling, pause/resume/cancel and execution history.
- Conditional checks with bounded polling and quotas.
- Notification preferences and delivery status.
- Safe action policies: automations may prepare drafts, but high-impact actions require configured approval.
- Idempotency, retries, dead-letter handling and audit logs.

### L. Settings, privacy and account controls
- Model/provider selection and usage visibility.
- Theme, language, accessibility and response preferences.
- Data export, conversation deletion, project deletion and account deletion pathways.
- Connected app inventory, scope visibility and disconnect/revocation instructions.
- Session management, account security and rate-limit handling.
- Privacy notices, retention disclosures and support diagnostics with secrets redacted.

### M. Safety, reliability and trust
- Central policy engine for content and tool actions.
- Age-appropriate experience and safety handling.
- Prompt-injection defenses across web pages, files, emails, code and tool output.
- Secrets redaction, tenant isolation, CSRF/CORS protections, abuse controls and rate limits.
- Audit trails for privileged actions without storing unnecessary sensitive payloads.
- Model evaluations for factuality, citation correctness, refusal quality, robustness and latency.
- Incident response, backups, restore drills, observability and rollback.
- Clear distinction among generated suggestions, retrieved facts, executed actions and verified results.

## 4. Product architecture target

Use explicit boundaries rather than one large chat handler:

1. **Experience layer** — chat, project workspace, file/voice controls, settings and tool consent.
2. **Conversation service** — durable messages, context assembly, streaming and history.
3. **Orchestrator** — intent classification, task graph, model routing and workflow state.
4. **Model gateway** — provider adapters, streaming normalization, quotas, timeouts and evaluation metadata.
5. **Retrieval service** — search providers, safe fetch, extraction, provenance and citation validation.
6. **Tool runtime** — capability registry, schema validation, scoped credentials, policy checks and approvals.
7. **Multimodal workers** — document, image, audio, video and data-analysis processing in isolated jobs.
8. **Memory/project service** — user-controlled preferences, project knowledge, retrieval and deletion.
9. **Persistence layer** — PostgreSQL for relational state; object storage for bounded files/artifacts; explicit retention.
10. **Observability/security plane** — audit, metrics, tracing, abuse detection, secret redaction and incident controls.

Every service must expose typed interfaces and have deterministic tests. External provider SDKs must stay behind adapters. Browser code must never receive provider secrets.

## 5. Delivery order

### Phase 0 — Audit and baseline (first)
- Inventory every route, component, service, migration, provider and test.
- Map existing code to this capability matrix.
- Mark each item `VERIFIED`, `PARTIAL`, `NOT IMPLEMENTED`, `BLOCKED` or `NOT APPLICABLE`.
- Add acceptance tests and a live-verification checklist.
- Capture mobile and desktop screenshots for UI regression.
- Do not change production data or credentials.

### Phase 1 — Reliable ChatGPT-class core
- Streaming chat and cancellation.
- Durable conversation history, search, rename/archive/delete.
- Robust Markdown/code/math rendering.
- Context management, retry/regenerate/edit.
- Account isolation and export/delete.
- Responsive UI and accessibility.

### Phase 2 — Research and browsing
- Search planning, safe retrieval, citations and provenance.
- Source comparison, evidence ledger and research reports.
- Prompt-injection defenses and retrieval benchmarks.
- Persisted, resumable research jobs.

### Phase 3 — Files and data analysis
- Safe document ingestion and citations to file sections.
- Image understanding and OCR.
- CSV/XLSX analysis and isolated Python execution.
- Artifact management and reproducible reports.

### Phase 4 — Projects and memory
- Projects, project files and project instructions.
- User-controlled memory summary and deletion.
- Cross-device synchronization and retention controls.

### Phase 5 — Voice and creative capabilities
- Consent-driven speech input/output.
- Image generation/editing.
- Optional video workflows only after separate evaluation.

### Phase 6 — Connectors and automations
- Finish GitHub/Drive/Cloudflare/Neon live owner-authorized E2E.
- Implement Gmail and Calendar least-privilege OAuth.
- Implement Render adapter only after threat model and approval UX.
- Build user-facing MCP/plugin registry and full disconnect lifecycle.
- Add scheduled tasks and notifications.

### Phase 7 — Advanced research and model development
- Sandboxed reproducible experiments.
- Student-model training using licensed/consented datasets.
- Benchmark registry, frozen holdouts, safety gates and rollback.
- Federated learning only as an opt-in research program with privacy/security evaluation; synthetic simulation is not production FL.

## 6. Definition of done

A capability is **VERIFIED** only when all apply:
- Production or explicitly named staging code exists.
- The UI exposes the feature honestly.
- Server-side authorization and data isolation are enforced.
- Unit, integration and negative/security tests pass.
- End-to-end test covers the actual user journey.
- Error, loading, cancellation and provider-outage paths work.
- Privacy, retention, export and deletion behavior are documented.
- Deployment SHA and test evidence are recorded.
- Any external account-dependent step is explicitly marked owner-dependent until completed.

A button, mock response, roadmap entry, passing build, or provider adapter without a real authorized account is not proof of a working feature.

## 7. Immediate engineering tasks

1. Perform source-level inventory of `src/components`, `src/app`, `src/features`, `src/lib`, `src/cloud-mesh`, `server.ts`, database migrations and CI workflows.
2. Replace broad product-level claims with a route/component/service-level evidence matrix.
3. Establish automated UI tests for the current chat workflow and mobile layout.
4. Prioritize streaming/history reliability before adding more integration cards.
5. Add missing capability work as small reviewable PRs, with CI and staging verification.
6. Keep production deployment and provider write scopes behind explicit owner approval.

## 8. Reference policy

Use official public product documentation and observable user-facing behavior as the reference for feature categories. Do not scrape private authenticated endpoints, bypass access controls, copy proprietary assets, extract hidden prompts/weights, or infer internal architecture from unsupported assumptions. Record the URL, access date, observed behavior and uncertainty for each reference used in future research.
