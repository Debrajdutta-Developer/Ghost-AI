# GHOST AI — Source-Level Product Audit (Phase 0)

**Audit date:** 2026-12-14  
**Audited ref:** `main` at `ac0e82300202fe475e346d7624d9f68c8eb5b029`  
**Method:** GitHub recursive tree inventory plus direct inspection of implementation files.  
**Important:** This is a source-level audit, not a live browser/device, provider-account or production penetration test.

## Executive finding

GHOST AI already has a substantial research-oriented application, security and Cloud-Mesh foundation. It is not yet a general ChatGPT-class assistant. The largest user-visible gaps are architectural, not cosmetic:

1. Chat generation is request/response JSON, not token streaming.
2. Conversation persistence is browser localStorage, not authenticated server-side cross-device history.
3. Voice UI only requests and immediately stops microphone access; it does not transcribe speech or send voice content.
4. The chat's “Create an image” shortcut only inserts a text prompt; no image-generation execution path is wired into that shortcut.
5. Attachments are converted client-side into data payloads and submitted through the analyze endpoint; this is not a complete document knowledge/grounded file workspace.
6. There is no general Projects workspace or user-controlled long-term memory lifecycle.
7. The main Express server currently exposes a small set of top-level API routes; it is not a complete connector/plugin platform.

These findings are based on code inspected below. Do not market any of these partial surfaces as complete capabilities.

## 1. Repository inventory

Recursive Git tree at the audited commit contains 391 entries (not truncated). Main areas:

- `src/app`: application shell and research workspace hook.
- `src/components`: chat, sidebar, settings, integration directory, research panels and composer.
- `src/features/chat`, `research`, `hypotheses`, `evidence`, `experiments`, `verification`: domain services and tests.
- `src/lib/ai`: model providers, routing, orchestration, live data, web search, source retrieval, citation and evidence verification.
- `src/lib/security`: authorization, human approvals, policy and audit support.
- `src/cloud-mesh`: capability registry, execution boundary, task/idempotency/quota core, Worker, provider adapters, vault and database migrations.
- `docs`, `features`, `scripts`, `.github/workflows`: architecture, status, migrations, operations and CI.

## 2. Capability evidence matrix

| Capability | Audited status | Source evidence | What is still needed |
|---|---|---|---|
| React chat workspace | PARTIAL / WORKING BASELINE | `src/app/App.tsx`, `src/components/ChatView.tsx`, `ChatComposer.tsx` | Full feature/accessibility/mobile regression tests |
| Message streaming | NOT IMPLEMENTED | `HttpAIProvider.analyzeResearch` awaits `fetch` then `res.json()`; server returns `res.json(...)` | SSE or fetch-stream protocol, incremental rendering, cancellation and reconnect tests |
| Stop generation | PARTIAL | `AbortController` in `useResearchWorkspace.ts` | Verify abort propagation through all upstream provider SDKs and no stale state races |
| Regenerate | PARTIAL | `regenerateChatMessage` in workspace hook | Verify correct prior context, retries, error state and regression tests |
| Edit user message | NOT VERIFIED | No end-to-end edit/resubmit UI flow evidenced in audited chat component | Implement edit, preserve message identity and branch semantics |
| Conversation create/select/delete | IMPLEMENTED LOCALLY | `AppSidebar.tsx`, `useResearchWorkspace.ts` | Server persistence, ownership, sync, rename/archive/search/export |
| Conversation persistence | LOCAL ONLY | `chat-service.ts` uses `ghost-ai-conversations-v1`; workspace uses localStorage | Authenticated server-side storage, multi-device sync, retention/export/delete |
| Context window | PARTIAL | Workspace takes last 4 messages and truncates content into a short context summary | Token-aware context builder, system/project context and summarization |
| Markdown rendering | IMPLEMENTED BASELINE | `MarkdownRenderer.tsx`, markdown parser and tests | Security review and richer code/math/table rendering tests |
| File attachments | PARTIAL | `ChatComposer.tsx` FileReader/data payload; `AIAttachment` schema | MIME/size validation, upload lifecycle, malware/parser isolation, file citations |
| Image understanding | PARTIAL / PROVIDER-DEPENDENT | Attachments can be submitted to model provider | End-to-end supported MIME/model validation and UI evidence |
| Video understanding | NOT VERIFIED | Video file selection exists | Actual extraction/transcription/frame pipeline and tested provider capability |
| Voice input | NOT IMPLEMENTED | `toggleVoice` obtains microphone permission, stops tracks, and toggles a boolean | Speech recognition/transcription, recording lifecycle, consent and tests |
| Voice output | NOT IMPLEMENTED | No TTS pipeline evidenced in audited files | TTS provider, playback controls, consent and tests |
| Image generation | NOT IMPLEMENTED | “Create an image” shortcut inserts a text prompt only | Image-generation adapter, output storage and user-facing generation UI |
| Live weather/news | IMPLEMENTED BASELINE | `/api/live`, `HttpAIProvider`, live-data router | Provider outage, source quality and location/locale regression tests |
| Web search/research | PARTIAL | `/api/search`, OpenAlex/Crossref/Wikipedia, optional Brave and bounded retrieval | General web page search/retrieval completeness, citations and injection tests |
| Research workflow | PARTIAL | Research domain services and orchestration | Durable jobs, resumability, evidence-quality evaluation |
| Python/data analysis sandbox | NOT IMPLEMENTED | No isolated user code execution worker found in audited inventory | Separate sandbox service, resource/network limits and artifact lifecycle |
| Projects/workspaces | NOT IMPLEMENTED | Current sections are chat/research domain panels | Project model, project files/instructions and isolation |
| Long-term memory | NOT IMPLEMENTED / NOT VERIFIED | No complete user-controlled memory service found in audited inventory | Review/edit/disable/delete lifecycle, provenance and retention |
| Gmail | NOT IMPLEMENTED | Integration status register | Least-privilege OAuth, mailbox routes and approval for sends |
| Google Calendar | NOT IMPLEMENTED | Integration status register | OAuth, event routes and approval for writes |
| GitHub / Drive / Cloudflare / Neon | CODE FOUNDATION; LIVE CONSENT PENDING | `src/cloud-mesh/providers`, OAuth, vault and integration status | Owner-authorized staging E2E and scope-specific verification |
| Render adapter | NOT IMPLEMENTED | Integration status register | Read-only service/deploy/log adapter and approval gates |
| MCP/plugin marketplace | PARTIAL FOUNDATION | Capability registry and provider execution | User-facing catalog, per-tool scopes, lifecycle, auditing and disconnect |
| Automations | PARTIAL FOUNDATION | Notification manager and Cloud-Mesh task primitives | User-facing schedules, recurrence, pause/cancel, action approval |
| Account/authentication | NOT VERIFIED FOR GENERAL CHAT USERS | Institutional authorization is present for restricted defensive capability | General account identity/session/tenant ownership for chat history and projects |
| Safety and API hardening | FOUNDATION PRESENT | Helmet, rate limits, policy, approvals, security tests | Dedicated security review and adversarial end-to-end tests |

## 3. Critical implementation details

### 3.1 Chat is not streaming

- Browser client: `src/lib/ai/http-provider.ts` calls `fetch('/api/ai/analyze')`, then awaits `res.json()`.
- Server: `server.ts` exposes `POST /api/ai/analyze` and sends JSON responses.
- Consequence: UI shows a waiting state until the whole answer arrives. A stop button exists, but there is no incremental token stream.
- Required design: typed event protocol (start, delta, metadata, completed, error), backpressure, disconnect cancellation, per-request IDs, safe partial-message persistence and deterministic tests.

### 3.2 History is device-local

- `src/features/chat/chat-service.ts` reads/writes `ghost-ai-conversations-v1` through Storage.
- `src/app/useResearchWorkspace.ts` also stores workspace state in localStorage.
- Consequence: data is not automatically synchronized between devices or browser profiles; clearing site storage can remove the local copy.
- Required design: authenticated owner-scoped PostgreSQL conversations/messages, pagination, optimistic UI, conflict handling, export/delete and retention controls. Do not migrate or upload existing browser history without explicit user consent.

### 3.3 Microphone button is not voice input

- `src/components/ChatComposer.tsx` requests `navigator.mediaDevices.getUserMedia({audio:true})`.
- It immediately stops every audio track and sets `isRecording=true`; clicking again merely sets it false.
- No transcription API, Web Speech recognition, MediaRecorder persistence or transcript-to-composer flow is wired in this function.
- Required design: consent-driven recording/transcription flow, visible recording indicator, cancel/submit controls, clear retention policy and browser capability fallback.

### 3.4 Attachments are not a full file workspace

- `AIAttachment` contains `name`, `mimeType`, `size`, `data`.
- Composer reads attachments into browser-side payloads; the analyze request is bounded by the Express JSON body parser.
- Consequence: this is an inline provider attachment path, not durable upload storage, multi-file indexing, chunked retrieval, file-level citations or secure project knowledge.
- Required design: explicit accepted type/size policy, MIME sniffing, safe parser worker, object storage, ownership checks, file citations and deletion lifecycle.

### 3.5 The model abstraction is narrow

- `src/lib/ai/provider.ts` defines `analyzeResearch` and optional evidence assessment.
- `src/lib/ai/factory.ts` selects Gemini or FreeModel.
- Consequence: no general streaming/tool-call/multimodal capability contract is exposed at the provider boundary.
- Required design: capability discovery per model, normalized streaming events, tool-call schema, image/audio support declarations, token usage and provider error taxonomy. Keep provider credentials server-side.

## 4. Immediate priority order

1. **P0 — Chat streaming contract:** add server/provider streaming without breaking current JSON compatibility; test stop/cancel and errors.
2. **P0 — Server-side conversation history:** define authenticated owner identity first; then implement PostgreSQL schema, repository, APIs, pagination and deletion/export. No anonymous global data.
3. **P0 — Attachment hardening:** validate type, byte size and count on both client and server; reject malformed/oversized payloads; add tests.
4. **P1 — Voice truthfulness:** either hide/disable the current non-functional microphone control until transcription exists, or implement and test the complete flow.
5. **P1 — Projects and memory:** separate project knowledge from user preferences; implement review/edit/disable/delete before any automatic personalization.
6. **P1 — Research UI citations:** source links, retrieval timestamp, citation validation state and source limitations must be visible.
7. **P2 — Tools/connectors:** Gmail/Calendar/Render and MCP lifecycle, read-only first and explicit approval for consequential actions.
8. **P2 — Sandboxed data analysis and image generation:** separate isolated execution and generation services.

## 5. Acceptance criteria for first release milestone

### Streaming
- First assistant token/event appears before provider completion.
- Stop cancels the browser request and upstream generation.
- Partial response is marked incomplete if cancelled.
- Provider errors are represented as structured, sanitized events.
- Existing non-streaming provider tests remain valid during migration.

### History
- Every record is scoped to authenticated owner ID and enforced in SQL/API.
- Conversation list is paginated and ordered by updated time.
- Rename/archive/delete/export endpoints have authorization tests.
- No data from one account can be read by another.
- Existing local history remains local unless the user explicitly opts into migration.

### Attachments
- Server validates actual byte length, count, MIME allowlist and decoded data size.
- Reject unsupported files with a clear user-visible message.
- No file bytes or secrets appear in logs.
- Malformed base64 and oversized payload tests pass.

## 6. Explicit non-goals

- Do not copy ChatGPT proprietary code, hidden prompts, weights, private APIs or datasets.
- Do not expose hidden reasoning traces; provide concise user-facing rationale, citations and action traces instead.
- Do not claim parity based on a visual resemblance or a passing build.
- Do not activate production Cloud-Mesh, perform provider writes, or import user data without explicit owner approval.

## 7. Next code PR

Implement **P0 streaming contract** as a small additive change:
- Keep existing `POST /api/ai/analyze` JSON path for compatibility.
- Add a distinct streaming endpoint and normalized event schema.
- Implement at least one provider adapter path; if upstream provider does not support streaming, return an explicit non-streaming fallback event rather than faking token deltas.
- Add server route tests, client parser tests, cancellation tests and malformed-stream tests.
- Switch chat UI only after all tests pass.
