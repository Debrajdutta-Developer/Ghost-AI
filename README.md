# GHOST AI

> **Evidence-led research intelligence.** Explore questions through structured reasoning, permitted source discovery, evidence analysis, hypotheses, experiments, and verification.

GHOST AI is a modular research workspace built with React, TypeScript, Vite, and Express. Its goal is to help users investigate questions rigorously—not to present generated text as verified truth.

**Production:** https://ghost-ai-omkf.onrender.com  
**Repository:** https://github.com/Debrajdutta-Developer/Ghost-AI  
**Android:** APK packaging is not included in this release yet. Until a signed APK is published, Android users can open the production URL in Chrome and use **Add to Home screen** where supported.  
**License:** MIT — see [LICENSE](LICENSE). You may use, modify and redistribute this project under the license terms.
**Status reviewed:** 15 December 2026

---

## Production status at a glance

The main application is deployed on Render. The production health endpoint has returned `status: ok`, strict sandbox mode, and a connected Neon source-snapshot database. The workspace backend migrations 011–014 are applied to production Neon and their row-level security policies were verified.

This does **not** mean every planned feature is production-ready. Use this table as the operational truth:

| Capability | Current status | Important limitation |
|---|---|---|
| Main web workspace | **Live** | Authentication is required for protected APIs. |
| Neon Auth | **Configured** | Email/password and OTP verification are enabled; OAuth provider credentials are not configured here. |
| AI provider boundary | **Implemented** | Requires a working server-side provider key and model ID. |
| FreeModel default/advanced routing | **Implemented** | Availability, rate limits, model catalogue and plan limits depend on FreeModel. |
| Independent model review | **Partial** | A second opinion is not factual verification or guaranteed consensus. |
| Public research discovery | **Available, bounded** | OpenAlex, Crossref and Wikipedia are not a universal web search engine. |
| Live source retrieval | **Opt-in / partial** | Exact hostname allowlist and rights/provenance configuration are required. |
| Source snapshots | **Implemented** | Hash integrity does not prove that a source supports a claim. |
| Persistent Library | **Backend deployed** | File-size and per-user quotas apply; verify authenticated upload/download in the live UI. |
| Scheduled tasks | **Implemented, E2E pending** | GitHub Actions OIDC dispatch is configured; a successful production dispatch has not yet been verified. Free hosting may delay runs. |
| Plugin drafts | **Implemented** | Generated handlers are TODO stubs; there is no trusted plugin runtime or automatic code execution. |
| Image generation | **Adapter implemented, disabled until configured** | Cloudflare Workers AI account credentials and usage allowance are required. Usage may be limited or billable. |
| Video generation | **Not implemented end-to-end** | No production video provider adapter, worker, storage pipeline, or UI flow is ready. |
| Music generation | **Not implemented end-to-end** | No production music provider adapter or worker is ready. |
| Durable media job platform | **Foundation only** | Production migrations 015/016, least-privilege runtime roles, object storage and workers are not configured. |
| ARTEMIS device integration | **Research candidate only** | No local device runtime or bridge is configured. |
| GHOST OS | **Architecture only** | Separate ecosystem track; no bootable image or installer exists. |

Do not interpret a visible button, roadmap entry, passing unit test, or healthy server as proof of a complete end-to-end feature.

---

## Product principles

1. **Evidence before certainty:** distinguish facts, assumptions, hypotheses, evidence, experiments, verification, and discovery claims.
2. **Traceability:** research conclusions should link to sources and explain uncertainty and limitations.
3. **No fabricated verification:** model agreement, confidence, citations, or hash checks are not proof by themselves.
4. **Provider independence:** AI vendors are accessed through server-side adapters; provider secrets never belong in browser code.
5. **Least privilege:** authenticated APIs enforce ownership, quotas, and database row-level security.
6. **Human control:** consequential, costly, or external actions require explicit authorization.
7. **Honest capability labels:** incomplete integrations remain marked partial, disabled, or planned.

## Core architecture

- **Frontend:** React, TypeScript, Vite.
- **API:** Express, TypeScript.
- **Database:** PostgreSQL on Neon.
- **Authentication:** Neon Auth / Better Auth integration.
- **AI provider boundary:** Gemini and FreeModel adapters; OpenAI-compatible FreeModel endpoint.
- **Research discovery:** OpenAlex, Crossref and Wikipedia public APIs.
- **Source retrieval:** opt-in HTTPS retrieval restricted to exact operator-approved hostnames.
- **Hosting:** Render production web service.
- **Testing:** TypeScript checks, unit/API tests, database integration tests, production build and CI workflows.

### Research lifecycle

A target research workflow is:

1. Decompose the question and define scope.
2. Separate known facts, assumptions and unknowns.
3. Discover permitted sources.
4. Build a supporting/contradicting/neutral evidence ledger.
5. Form falsifiable hypotheses and counter-hypotheses.
6. Design reproducible experiments with controls and metrics.
7. Execute only approved, bounded experiments.
8. Independently verify results.
9. Produce a report with citations, uncertainty, failures and limitations.
10. Promote discovery claims only after required evidence and human review.

Not every stage is currently automated end-to-end.

---

## Chat inference and device storage

The main chat path uses GHOST AI's server-side `AIProvider` boundary and streaming API. Browser code does not download or cache model weights. Model inference runs through the server-configured provider (FreeModel or Gemini); provider credentials remain server-side.

Connecting a user's Render or Vercel account does **not** automatically provide AI inference compute. Those integrations manage the user's hosting projects and services. A model runtime still needs a separately provisioned, compatible host and sufficient CPU/GPU memory. Free hosting tiers can sleep, impose strict limits, or be unsuitable for model weights. GHOST AI must not claim that Render/Vercel free tiers provide unlimited or always-on model inference.


## AI providers and model configuration

All provider credentials must be stored in the hosting provider's **server-side encrypted environment settings**. Never put API keys in `VITE_*` variables, frontend source, commits, screenshots, issues, or chat messages.

### FreeModel

The production configuration currently targets the OpenAI-compatible endpoint:

`https://freemodel.in/v1`

Relevant server-only variables:

- `GHOST_AI_PROVIDER=freemodel`
- `FREEMODEL_BASE_URL=https://freemodel.in/v1`
- `FREEMODEL_DEFAULT_API_KEY`
- `FREEMODEL_ADVANCED_API_KEY`
- `GHOST_AI_MODEL`
- `GHOST_AI_COMPLEX_MODEL`
- `GHOST_AI_REVIEW_MODEL` (optional reviewer model)

Use exact model IDs visible to the configured key in the provider's model catalogue. Model availability and free quotas can change. A free plan does not mean unlimited requests or guaranteed uptime.

### Gemini

Optional alternative provider:

- `GHOST_AI_PROVIDER=gemini`
- `GEMINI_API_KEY`
- `GHOST_AI_MODEL` set to a currently available Gemini model ID.

Do not assume a model ID in an old example remains available; verify it against the provider's current documentation and account access.

### Routing and review

The deterministic router can select default or advanced model paths. An advanced request may receive an additional reviewer response when configured and available. That reviewer output is an unverified second opinion, not a fact-checking authority. Provider failure, rate limits, or unavailable models can reduce functionality.

---

## Research discovery and source retrieval

### Public discovery APIs

The bounded search endpoint can discover:

- **OpenAlex** — scholarly works and publication metadata.
- **Crossref** — DOI and publication metadata.
- **Wikipedia** — general-reference discovery.

These public services do not require a paid search subscription for the baseline integration, but each has its own rate limits, availability, and acceptable-use policy. They are not a replacement for a general-purpose web search engine.

Optional providers such as Brave Search or Flowda require their own account/API credentials and may have paid or limited tiers. They are not mandatory for the default discovery path.

### Live source retrieval

Live retrieval is disabled unless the server operator configures:

- `GHOST_SOURCE_ALLOWED_HOSTS` — exact comma-separated hostnames; no wildcards.
- `GHOST_SOURCE_RIGHTS_BASIS` — operator-reviewed access/reuse basis.

Only permitted public HTTPS sources should be allowlisted. Redirects, private/reserved destinations, unsupported content types and oversized responses are rejected. Retrieved content is untrusted input. Search snippets are discovery leads, not evidence. A source hash proves snapshot integrity, not that a citation supports a claim.

See [Source Retrieval Workflow](docs/architecture/SOURCE_RETRIEVAL_WORKFLOW.md).

---

## Image, video and music generation: current limits and API integration

This section is deliberately explicit so users do not mistake a placeholder or an unfinished worker for a working media generator.

### Images

A Cloudflare Workers AI image adapter exists for:

`@cf/black-forest-labs/flux-1-schnell`

It is disabled when credentials are absent. To enable it, an account owner must configure these server-only Render environment variables:

- `GHOST_IMAGE_CLOUDFLARE_ACCOUNT_ID`
- `GHOST_IMAGE_CLOUDFLARE_API_TOKEN`

The token must have only the required Workers AI permissions. Check the current Cloudflare plan, model availability, usage allowance and pricing before enabling it. Do not assume image generation is unlimited or permanently free. Generated images are intended to be stored in the user's Neon Library, subject to the configured storage limits.

**Current limitation:** the adapter's existence does not mean the production image-generation flow has been activated or passed a full authenticated end-to-end test.

### Video

Video generation is **not yet connected to a production provider API**. The shared media job contract is present, but the video adapter/worker and production deployment are incomplete.

A video provider must be selected and integrated through a server-side adapter. Before enabling it, verify:
- API access and account eligibility;
- free credits, per-second/per-job pricing and rate limits;
- output resolution, duration, watermark and queue limits;
- commercial-use and model licensing terms;
- secure callback/webhook verification and artifact storage.

Do not claim that video generation is free unless the provider's current plan explicitly confirms it. Many video APIs offer trial credits rather than a continuing free allowance.

### Music

Music generation is also **not yet connected end-to-end**. A provider adapter, worker, licensing review and storage/metadata path are still required. Do not promise free or commercial-use music generation without verifying the provider's current terms.

### Why these features are not simply switched on

A reliable media service needs more than an API URL. It needs secret management, quota enforcement, asynchronous job states, retries, cancellation, storage, ownership checks, abuse controls, licensing review and cost limits. Production media migrations 015/016, restricted database runtime roles, object storage and workers are still pending.

**No paid provider, billing plan, bucket, or usage-based service is activated automatically by this repository.** An account owner must supply credentials and approve any cost-bearing setup. Never commit provider keys to GitHub.

---

## User-owned cloud resources (BYOC)

GHOST AI's Cloud-Mesh control plane is designed around **Cloud Conductor, not Cloud Landlord**: users authorize their own infrastructure, and GHOST AI operates only within registered capabilities and grants.

The current BYOC connector implementation adds these **read-only inventory** integrations:

| Provider | What GHOST AI can inspect | Credential model |
|---|---|---|
| GitHub | Connected profile and authorized repository workflows | OAuth / GitHub App |
| Google Drive | GHOST AI backup files | OAuth |
| Cloudflare | Pages project metadata | User-supplied API token |
| Neon | Project and branch metadata | User-supplied API key |
| Render | Service metadata (not environment-variable values) | User-supplied API key with service Read permission |
| Vercel | Project metadata (not environment-variable values) | User-supplied access token with project Read permission |

Render and Vercel credentials are sent only to the authenticated server endpoint, verified with bounded read-only API requests, and persisted through the existing envelope-encrypted owner vault. They are never returned to the browser, passed to model prompts, or logged. Disconnect removes the local encrypted credential; users must also revoke the original API key/token in the provider dashboard.

**Important boundaries:**
- Render and Vercel adapters currently list services/projects only. They do not create, modify, deploy, restart, or delete resources and do not read environment-variable values.
- Provider quota/compute availability is reported as unknown unless a provider exposes an authoritative metric. API rate-limit headers are not the same as free-tier compute allowance.
- Connecting Render or Vercel does not make those platforms an AI inference engine. A model runtime must be separately deployed and fit the host's memory, CPU/GPU, duration, storage, and plan limits. Free tiers can sleep or be unsuitable for model weights.
- Chat inference remains server-side through the configured FreeModel/Gemini provider boundary. The browser no longer downloads model weights. Using each user's own AI inference quota is a separate integration and is not implied by connecting a hosting account.
- The Cloud-Mesh Worker, its Hyperdrive binding, production vault secrets, and production provider onboarding remain separate deployment gates. Code in this feature branch is not proof of a live production connector.

## Workspace backend

The production workspace backend includes:

- **Persistent Library:** authenticated file metadata/content APIs with ownership enforcement, MIME/signature validation and quotas (5 MB per file; 100 files and 50 MB per user).
- **Scheduled tasks:** one-time, hourly, daily and weekly task records, run history, leases, retries and bounded claiming.
- **Plugin drafts:** curated catalog, manifest validation and downloadable starter bundles. Generated handler stubs are not executable plugins.
- **Neon RLS:** workspace tables use forced row-level security and owner policies.

### Scheduler status

The GitHub Actions workflow requests a short-lived OIDC token and calls the internal Render dispatch endpoint. The server validates the token's issuer, audience, repository, workflow, ref and event. No long-lived shared scheduler secret is required for this path.

The workflow is configured for five-minute dispatch, but a successful end-to-end production task execution has not yet been observed. Render free-tier cold starts and GitHub scheduling delays can make actual execution later than the configured interval.

---

## Security and privacy

- Never expose provider credentials in browser bundles or API responses.
- Keep database URLs and OAuth secrets server-side.
- Use least-privilege provider tokens and database roles.
- Enforce owner-scoped data access and RLS.
- Treat source pages, uploaded files, model output and plugin drafts as untrusted.
- Apply timeouts, request-size limits, quotas and sanitized error handling.
- Keep plugin code non-executable until a separately reviewed sandbox/runtime exists.
- Do not use unlicensed or unconsented data for model training.
- Do not enable production writes or paid services without explicit approval.

Report suspected vulnerabilities privately to the repository owner rather than publishing exploit details.

---

## Quick start (local development)

Requirements:
- Node.js **22.18+** (see `package.json`).
- npm.
- A server-side AI provider key for live model requests.
- Neon/PostgreSQL only for features that require persistent database access.

1. Clone the repository:

   ```bash
   git clone https://github.com/Debrajdutta-Developer/Ghost-AI.git
   cd Ghost-AI
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a local environment file:

   ```bash
   cp .env.example .env
   ```

4. Add only the credentials required for the feature being tested. Keep `.env` untracked and private. Never use production credentials for local experiments.

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Run quality checks:

   ```bash
   npm run lint
   npm test
   npm run build
   ```

The development server runs the Express API and Vite middleware. Some integration tests require a disposable test database and are skipped unless their documented test environment variables are supplied. Do not point test migrations at production.

---

## Deployment

The production web service is hosted on Render:

- Service URL: https://ghost-ai-omkf.onrender.com
- Health endpoint: https://ghost-ai-omkf.onrender.com/api/health
- Build: `npm install && npm run build`
- Start: `npm start`
- Health check path: `/api/health`

Production secrets belong in Render's encrypted Environment settings. Database schema changes must follow the migration runbook and be tested on a separate Neon branch before production application.

### Verified production database state

Workspace migrations **011–014** are applied to Neon production `main`; the four workspace tables and their forced RLS owner policies were verified. Media migrations **015/016 are not applied to production**. Do not run media migrations until runtime roles, storage, worker configuration and rollback plan are ready.

---

## Documentation map

| Document | Purpose |
|---|---|
| [Workspace backend status](docs/WORKSPACE_BACKEND_STATUS.md) | Detailed production state and remaining workspace blockers |
| [Feature catalog](features/FEATURE_CATALOG.md) | Full product scope and design intent |
| [Implementation status](features/IMPLEMENTATION_STATUS.md) | Verified, partial, blocked and planned implementation |
| [Delivery backlog](features/DELIVERY_BACKLOG.md) | Prioritized engineering tasks and acceptance criteria |
| [Architecture principles](features/ARCHITECTURE_PRINCIPLES.md) | Product, privacy and security rules |
| [System architecture](docs/architecture.md) | Modules, APIs and boundaries |
| [Source retrieval workflow](docs/architecture/SOURCE_RETRIEVAL_WORKFLOW.md) | Search, allowlists, retrieval and citation limits |
| [Research model](docs/research-model.md) | Epistemic model and research lifecycle |
| [GHOST OS overview](os/README.md) | Separate Linux ecosystem track |

## Roadmap priorities

1. Complete authenticated end-to-end QA for chat, Library, authentication and scheduled tasks.
2. Verify scheduler OIDC dispatch and record a successful run.
3. Finish production media architecture before enabling image/video/music providers.
4. Add controlled provider adapters with documented quotas, licensing, cost limits and safe failure handling.
5. Improve source retrieval and evaluate citation-to-claim support.
6. Complete mobile accessibility, reliability and recovery tests.
7. Keep GHOST OS and other ecosystem tracks separate from the core application release gates.

## License and third-party services

Check the repository's license files and each dependency/model/provider's current terms before redistribution or commercial use. GHOST AI does not grant rights to third-party models, datasets, generated media, source content, or APIs. Provider plans, prices, free quotas and model availability can change; verify them with the provider before enabling a feature.

---

**GHOST AI is an evolving research platform.** Its production web workspace is live, while several advanced integrations remain partial or disabled. This README distinguishes what is deployed from what is still planned.
