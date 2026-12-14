# GHOST AI Media Platform Architecture

Status: approved target architecture; implementation is staged and is not yet production-ready.

## Product decisions

- Access: public registration; every generation request still requires an authenticated account.
- Commercial compatibility: every model, weight, tokenizer, VAE, adapter, dataset and runtime dependency must pass a license review before production enablement.
- Quality: balanced presets, with measured latency and output quality rather than model-name assumptions.
- Storage: temporary generated outputs plus an explicit save-to-Library path.
- Quota policy: no fixed per-user daily generation allowance is promised. Requests are admitted by available capacity, fair-use controls, queue policy and abuse prevention. This is not infinite throughput or guaranteed zero-cost compute.

## Architecture

1. React Creative Studio: Image, Video and Music modes share a consistent job experience.
2. Express Media API: authentication, input validation, idempotency, job submission, status, cancellation and output authorization.
3. Durable control plane: PostgreSQL is the source of truth for jobs, ownership, state transitions, attempts, model selection and output metadata.
4. Queue/dispatcher: claims jobs using leases and bounded concurrency. PostgreSQL-backed claiming is the initial implementation; do not introduce Redis until measured throughput justifies it. Migration 013 creates the owner-scoped durable job table and the owner-scoped application repository supports idempotent submission, reads and queued-job cancellation. Migration 014 adds capability-filtered `FOR UPDATE SKIP LOCKED` claiming, bounded leases, heartbeat, start, completion, retryable failure and stale-lease recovery. Worker functions are SECURITY INVOKER and require a separate NOLOGIN, non-BYPASSRLS `ghost_media_worker_runtime` group role with column-limited table grants and its own RLS policy. A separate dispatcher login must be provisioned as a member of that role; never reuse the user-facing API database credential or expose the dispatcher database credential to GPU worker processes. The roles must be created by a database administrator before migrations 013/014: `CREATE ROLE ghost_media_api_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;` and `CREATE ROLE ghost_media_worker_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;`. Create separate login roles as members of the corresponding group; never grant BYPASSRLS. The private worker channel must authenticate each worker and derive its model/media capabilities from a trusted registry before the dispatcher calls the claim repository; worker-supplied capability arrays are not trusted. Do not create login passwords or credentials in source control.
5. Worker control process and Python GPU workers: a Node-side dispatcher uses `GHOST_MEDIA_DISPATCHER_DATABASE_URL`, a dedicated login that is a member of `ghost_media_worker_runtime`; the database credential stays only in the API control plane. The private `/internal/media/workers` API authenticates workers with server-side bearer tokens from `GHOST_MEDIA_WORKERS_JSON`. Each registered worker receives only its configured media types, model IDs and bounded concurrency; clients cannot submit or override those capabilities. Workers claim, start, heartbeat, request a short-lived signed upload URL, upload directly to S3-compatible storage and acknowledge completion. The authenticated worker protocol and a standalone Cloudflare image queue worker are implemented (`npm run worker:media:image`). This is an optional provider-backed image pilot, not a dedicated GPU worker. Persistent self-hosted GPU workers and Music/Video model runtimes remain pending.
6. Model registry: versioned model IDs, runtime requirements, license evidence, allowed commercial use, input/output limits and benchmark records.
7. Object storage: the S3-compatible adapter signs short-lived PUT and GET URLs for R2 or another path-style S3-compatible endpoint. PostgreSQL stores object keys and metadata, never large media blobs. Configure a bucket lifecycle rule to delete `media/temporary/` objects after 24 hours; permanent Library objects are retained until user deletion.
8. Observability: queue depth, oldest queued age, worker heartbeat, GPU memory, generation latency, failure category, storage use and provider/model version.

## Job lifecycle

`queued -> claimed -> running -> succeeded | failed | cancelled | expired`

- Every submit request carries an idempotency key scoped to the authenticated user.
- Claiming is transactional and lease-based; expired leases can be reclaimed.
- Retries are bounded and only applied to retryable failures.
- Cancellation is owner-authorized for queued, claimed and running jobs. Cancelling clears the lease; the worker's next heartbeat is rejected and it must stop at a safe processing checkpoint. A late completion cannot overwrite the cancelled state.
- A generated object is temporary by default with a configurable TTL. Saving to Library creates/retains a durable user-owned object.
- Output download is authorized against the owning user; object-store URLs are short-lived.
- Job status responses never expose worker credentials, internal hostnames or provider secrets.

## Provider and worker contract

The application must depend on a media-generation interface, not a specific vendor SDK. Provider adapters are selected by model registry and worker capability. Cloudflare Workers AI may remain an optional development adapter, but it is not the unlimited-production architecture.

Colab and Kaggle are development/benchmark environments only. Their interactive runtimes, quotas and session lifecycle are not treated as reliable always-on production workers, and no session-rotation or quota-bypass behavior is permitted.

## Model selection policy

Initial candidates to benchmark (not pre-approved production selections):

- Image: FLUX.1 Schnell; verify the exact model-weight license and all bundled components.
- Video: LTX family and Wan family; compare quality, VRAM, speed, output duration and the exact commercial terms for each checkpoint.
- Music: Stable Audio family; verify the specific checkpoint and intended output use. Do not assume a code license grants commercial rights to weights or training data.

A model is production-eligible only after a recorded review of code license, weight license, usage restrictions, attribution, redistribution, safety policy, runtime requirements and benchmark results. Non-commercial weights are excluded from the commercial production registry.

## Capacity and cost policy

"No fixed daily quota" means the platform does not advertise a daily per-user generation allowance. It does not mean unlimited simultaneous jobs, unlimited output size, guaranteed availability or zero operating cost. The scheduler enforces a five-active-job per-account queue ceiling (not a daily quota), worker-specific concurrency, queue backpressure, storage limits, request-size limits and abuse controls. The per-account admission lock prevents simultaneous submissions from racing past the active-job ceiling. Public access without authentication or capacity controls would expose the service to denial-of-wallet and denial-of-service risks.

Free notebooks are useful for repeatable experiments and model comparisons, not public production serving. A production deployment requires a persistent, authorized GPU host or a provider whose terms explicitly permit the intended serving pattern. Cost must be measured per successful output, including idle time, retries, bandwidth and storage.

## Staged implementation

1. Define shared job contract and model registry metadata.
2. Add durable PostgreSQL job repository, migrations and idempotent submission. Migration 013 creates the owner-scoped job table; migration 014 adds worker claim/lease/heartbeat/retry/recovery functions. Apply migrations only after pre-provisioning and reviewing the dedicated worker role and intended database.
3. Add authenticated dispatcher/worker protocol and a deterministic mock worker for CI. The HTTP protocol, server-side worker registry, trusted capability checks, concurrency admission and signed upload route are implemented; a persistent GPU worker process remains pending.
4. Add S3-compatible temporary and Library storage adapter. The signed URL adapter and owner-authorized download URL are implemented; configure R2/S3 credentials and lifecycle policy before enabling storage.
5. Move image generation onto the job pipeline; keep the existing Cloudflare adapter optional.
6. Add music worker after license and quality review.
7. Add video worker after VRAM, latency, duration and cost benchmarks.
8. Run security, failure-recovery, concurrency, mobile UX and load tests before public rollout.

## Acceptance criteria

- A request survives API process restarts and worker interruption.
- Duplicate submissions with the same user/idempotency key do not create duplicate jobs.
- A worker cannot claim work outside its registered capability.
- Job state transitions are validated and auditable.
- Temporary outputs expire; saved Library items persist and are user-authorized.
- Provider/model/license metadata is visible to operators and attached to each output.
- Tests cover retries, expired leases, cancellation, cross-user access denial and provider failure.
- No feature is marketed as "unlimited" without a clearly defined capacity and availability contract.


## Deployment configuration (server-only)

- `GHOST_MEDIA_MIGRATION_DATABASE_URL`: elevated TLS PostgreSQL migration identity used only by the manual `npm run db:migrate:media-jobs` command; never configure this on the web or worker runtime.
- `GHOST_MEDIA_API_DATABASE_URL`: dedicated TLS PostgreSQL login that is a member of the pre-provisioned `ghost_media_api_runtime` NOLOGIN role. It is used only for owner-scoped job submission, cancellation and Library metadata reads.
- `GHOST_MEDIA_DISPATCHER_DATABASE_URL`: dedicated TLS PostgreSQL login that is a member of `ghost_media_worker_runtime`; do not use the user-facing database URL here and never distribute this credential to GPU workers.
- `GHOST_MEDIA_WORKERS_JSON`: JSON array of trusted worker registrations. Each entry contains `id`, a random bearer `token` of at least 32 characters, `mediaTypes`, `modelIds` and `maxConcurrentJobs` (1–8). Store this only as a server secret and rotate tokens when workers are replaced.
- `GHOST_MEDIA_S3_ENDPOINT`, `GHOST_MEDIA_S3_BUCKET`, `GHOST_MEDIA_S3_ACCESS_KEY_ID`, `GHOST_MEDIA_S3_SECRET_ACCESS_KEY`: HTTPS S3-compatible storage settings. Cloudflare R2 uses the account S3 endpoint and region `auto`.
- `GHOST_MEDIA_MODELS_JSON`: server-owned model registry. A model is exposed only when `enabled=true`, `commercialUseAllowed=true`, and a concrete HTTPS license-evidence URL and revision are supplied. This is an operator attestation, not an automatic legal review; check the exact checkpoint and all components before enabling it.

The API exposes authenticated `POST /api/media/jobs`, `GET /api/media/jobs/:jobId`, `DELETE /api/media/jobs/:jobId`, `GET /api/media/models` and `GET /api/media/library`. Successful jobs with `retention=library` create an owner-scoped metadata record in `ghost_media_library_items`; output bytes stay in object storage. The worker control API is private and uses `Authorization: Bearer <worker-token>` at `/internal/media/workers/claim` and the job-specific start, heartbeat, upload-url, complete and fail routes. Do not put worker tokens, S3 keys or database URLs in browser code, notebooks or Git.


## Cloudflare image pilot worker

Deploy a separate persistent Node worker service from the same repository with start command `npm run worker:media:image`. It requires the dispatcher database URL, Cloudflare Workers AI account/token, S3-compatible storage credentials, and an enabled `cloudflare.flux-1-schnell` image entry in `GHOST_MEDIA_MODELS_JSON`. The worker claims only that image model, uses bounded retries and a one-job concurrency ceiling, uploads to the signed object URL, then acknowledges completion. The service is not automatically started by the web API process. Cloudflare provider quotas and availability still apply.
