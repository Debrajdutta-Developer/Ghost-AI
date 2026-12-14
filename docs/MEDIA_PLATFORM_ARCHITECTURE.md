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
4. Queue/dispatcher: claims jobs using leases and bounded concurrency. PostgreSQL-backed claiming is the initial implementation; do not introduce Redis until measured throughput justifies it. Migration 013 creates the owner-scoped durable job table and the owner-scoped application repository supports idempotent submission, reads and queued-job cancellation. Migration 014 adds capability-filtered `FOR UPDATE SKIP LOCKED` claiming, bounded leases, heartbeat, start, completion, retryable failure and stale-lease recovery. Worker functions are SECURITY INVOKER and require a separate NOLOGIN, non-BYPASSRLS `ghost_media_worker_runtime` group role with column-limited table grants and its own RLS policy. A separate dispatcher login must be provisioned as a member of that role; never reuse the user-facing API database credential or expose the dispatcher database credential to GPU worker processes. The role must be created by a database administrator before migration 014, for example `CREATE ROLE ghost_media_worker_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;`. The private worker channel must authenticate each worker and derive its model/media capabilities from a trusted registry before the dispatcher calls the claim repository; worker-supplied capability arrays are not trusted. Do not create login passwords or credentials in source control.
5. Worker control process and Python GPU workers: a Node-side dispatcher uses a dedicated worker database login that is a member of `ghost_media_worker_runtime`; Python GPU workers advertise capabilities (media type, model, VRAM class, supported formats) and receive only leased jobs over a private authenticated worker channel. Workers heartbeat, upload outputs and acknowledge completion. The worker HTTP authentication/channel implementation is still pending.
6. Model registry: versioned model IDs, runtime requirements, license evidence, allowed commercial use, input/output limits and benchmark records.
7. Object storage: S3-compatible storage for temporary and permanent objects. PostgreSQL stores object keys and metadata, never large media blobs.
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

"No fixed daily quota" means the platform does not advertise a daily per-user generation allowance. It does not mean unlimited simultaneous jobs, unlimited output size, guaranteed availability or zero operating cost. The scheduler must enforce global and per-account concurrency, queue backpressure, storage limits, request-size limits and abuse controls. Public access without authentication or capacity controls would expose the service to denial-of-wallet and denial-of-service risks.

Free notebooks are useful for repeatable experiments and model comparisons, not public production serving. A production deployment requires a persistent, authorized GPU host or a provider whose terms explicitly permit the intended serving pattern. Cost must be measured per successful output, including idle time, retries, bandwidth and storage.

## Staged implementation

1. Define shared job contract and model registry metadata.
2. Add durable PostgreSQL job repository, migrations and idempotent submission. Migration 013 creates the owner-scoped job table; migration 014 adds worker claim/lease/heartbeat/retry/recovery functions. Apply migrations only after pre-provisioning and reviewing the dedicated worker role and intended database.
3. Add authenticated dispatcher/worker protocol and a deterministic mock worker for CI. The database repository contract exists; the HTTP worker authentication protocol and worker process remain pending.
4. Add S3-compatible temporary and Library storage adapter.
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
