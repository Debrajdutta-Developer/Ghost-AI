# Zero-Cost Media Generation — Integration and Notebook Pilot Plan

## Goal

Test open-source image, video, and music models without third-party inference API tokens or per-request API charges. A free notebook is a temporary, quota-limited interactive environment—not a permanent GPU server. GHOST AI must not disguise a notebook as an always-on backend or bypass provider limits.

This document is a plan. It does not claim media generation is already live.

## Notebook provider constraints

### Kaggle

- Kaggle's official efficient-GPU guide currently documents a weekly GPU quota of 30 hours (the available quota can vary with platform conditions).
- Interactive sessions have a documented 60-minute idle timeout.
- Use Kaggle first for a manually started, interactive proof-of-concept notebook: load one approved model, generate a small test image, save the output, and record runtime/GPU/memory results.
- Do not treat Kaggle as an always-on public inference API, a guaranteed background worker, or a way to chain sessions indefinitely.
- A new session may be started only when Kaggle makes it available and the account remains within its current quota and rules. No automatic account/session rotation or limit evasion.

Official guide: https://www.kaggle.com/docs/efficient-gpu-usage

### Google Colab Free

- Google's FAQ says free runtimes can run for at most 12 hours, but actual availability and idle limits vary and are not guaranteed.
- Colab's managed-runtime rules prohibit distributed-computing workers, remote-control patterns, and using multiple accounts to work around usage restrictions.
- Google specifically notes that free runtimes used for content generation through a web UI are commonly terminated.
- Therefore, Colab Free is not an acceptable always-on GHOST AI media backend or automatic worker pool. It may be used for ordinary interactive learning/experimentation that complies with Colab's rules.

Official FAQ: https://research.google.com/colaboratory/faq.html

## Hosted image generation — Cloudflare Workers AI Free allocation

GHOST AI already contains a server-side Cloudflare Workers AI adapter for `@cf/black-forest-labs/flux-1-schnell`. This is a separate path from the Colab notebook pilot and is the preferred path for an in-chat image-generation experience when the account's free allocation is available.

- Cloudflare's current Workers AI pricing documentation lists a **10,000 Neurons/day free allocation** on the Workers Free plan. The allocation resets at 00:00 UTC.
- The FLUX.1 Schnell model is available in Workers AI. Its pricing is measured in Neurons; usage depends on output tiles and inference steps.
- On the Free plan, requests beyond the daily free allocation fail rather than silently becoming paid usage. Do not upgrade the account to a paid plan or enable paid overage for this project without explicit owner approval.
- The server requires `GHOST_IMAGE_CLOUDFLARE_ACCOUNT_ID` and `GHOST_IMAGE_CLOUDFLARE_API_TOKEN`. Keep both in the hosting provider's server-side secret store; never expose them to browser code, logs, Git history, or client-visible settings.
- The current image API also requires the persistent Library repository to be configured. Generated images are saved to the authenticated user's Library.
- Show a clear unavailable/quota-exhausted state. Never silently fall back to a paid provider.

Official references:
- Workers AI pricing and free allocation: https://developers.cloudflare.com/workers-ai/platform/pricing/
- FLUX.1 Schnell model and request parameters: https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/

This is a free-tier quota, not unlimited free inference. Availability, model limits, and provider terms can change. Colab remains a manual experiment path; it is not used as a production web endpoint.

## Google Colab — manual image pilot

The active trial is now a separate Colab notebook:

- Notebook: `notebooks/colab_image_generation_pilot.ipynb`
- Open directly: https://colab.research.google.com/github/Debrajdutta-Developer/Ghost-AI/blob/feature/local-free-media-engines/notebooks/colab_image_generation_pilot.ipynb
- Choose `Runtime → Change runtime type → T4 GPU` (or another GPU actually offered by Colab). GPU availability is not guaranteed.
- Run the cells from top to bottom. The notebook checks CUDA before installing the model stack, verifies installed package versions, loads one public model, generates one image, and downloads a ZIP containing the PNG and run manifest.

### Dependency conflict remediation

The saved successful Colab run used the dependency ranges currently present in the notebook:
- `huggingface-hub >=0.25,<1` (resolved to `0.36.2`)
- `diffusers >=0.30.0,<1` (resolved to `0.39.0`)
- `transformers >=4.45.0,<5` (resolved to `4.57.6`)
- `accelerate >=1.1,<2` (resolved to `1.16.0`)
- `safetensors >=0.4,<1` (resolved to `0.8.0`)

The saved output confirms that Diffusers imported, CUDA remained available, the model loaded, and image generation completed with this package set. However, Colab's preinstalled `gradio` / `gradio-client` packages declare a newer Hugging Face Hub requirement (`>=1.16,<3`), so pip may report a resolver conflict. This pilot does not use Gradio; the successful image run does **not** prove that the entire preinstalled Colab environment is dependency-clean. Do not describe these versions as a fully compatible Gradio stack. If a future GHOST AI UI needs Gradio, resolve and test that environment separately rather than changing package versions blindly.

Official references:
- Colab FAQ and resource limits: https://research.google.com/colaboratory/faq.html
- Colab runtime versions: https://research.google.com/colaboratory/runtime-version-faq.html
- Diffusers installation: https://huggingface.co/docs/diffusers/installation
- Transformers installation: https://huggingface.co/docs/transformers/installation

Colab Free remains an interactive learning/experimentation environment only. Do not expose the notebook as a public API, run a distributed worker, automate session replacement, or attempt to bypass resource limits. Colab says free GPU availability and usage limits vary; content-generation web UIs and worker-style use may be terminated.

## Pilot sequence

1. Try the dedicated Colab notebook manually first; use Kaggle as an alternative manual pilot when an eligible GPU is available.
2. Start with image generation only. Keep the first test small; record model name/revision, model license, GPU type, VRAM, runtime, and output dimensions.
3. Save generated outputs and a small run manifest to a user-controlled persistent destination before the notebook stops. Notebook-local temporary storage must be treated as disposable.
4. Test checkpoint/resume only if the selected model or workflow supports it. Do not claim that a finished image-generation request can be resumed mid-inference.
5. Evaluate video and music separately after image generation succeeds; their model weights, memory needs, and licenses differ.
6. Only after the pilot is reproducible should GHOST AI add a UI for submitting/downloadable jobs. A user-operated notebook export/import workflow is the initial safe integration boundary—not a hidden remote worker.
7. Do not automatically launch replacement sessions. A user may manually start a new permitted session and resume eligible queued work.

## Important deployment constraint

The production GHOST AI web app runs on Render. Render's ordinary web instance is not a GPU inference host, and a browser user's localhost is not reachable from the Render server. Therefore:
- Do not point the hosted backend at localhost and claim that it reaches the user's device.
- Do not ship public shared inference endpoints as free forever; they can impose quotas, disappear, or charge later.
- Do not download multi-gigabyte model weights into the web deployment image.
- Do not make the user supply Cloudflare, Hugging Face, or other provider API tokens for a local mode.
- The UI must clearly distinguish Local / user-operated notebook mode (no inference API token; provider limits apply) from Hosted provider mode (may cost money).

## Candidate open-source projects

| Capability | Project | Upstream | License / caveat | Intended integration |
|---|---|---|---|---|
| Image workflow runtime | ComfyUI | https://github.com/Comfy-Org/ComfyUI | GPL-3.0; preserve notices and review distribution obligations | Local companion runtime; call its documented workflow API |
| Video model | Wan2.1 | https://github.com/Wan-Video/Wan2.1 | Apache-2.0 repository; model weights and dependencies must be checked individually | Optional ComfyUI workflow; 1.3B T2V is the lightest listed variant but still reports about 8.19 GB VRAM |
| Music model candidate | AudioCraft / MusicGen | https://github.com/facebookresearch/audiocraft | Code MIT, but published model weights are CC-BY-NC-4.0; non-commercial only | Do not enable in a commercial generation service; consider only for personal/non-commercial use after explicit acknowledgement |
| Music model candidate | ACE-Step | https://github.com/ACE-Music/ACE-Step | Repository code license and model-weight license are separate; verify exact checkpoint terms before enabling | Candidate only; no checkpoint is approved by this document |

No upstream repository should be copied wholesale into this codebase. Integrate through documented APIs or a separately installed local companion process, retain attribution and license notices, pin versions, and scan dependencies.

## Target architecture

1. In-chat image generation uses the authenticated GHOST AI image route and the Cloudflare Workers AI Free allocation when configured; the server saves the result to the user's Library and the chat displays it inline.
2. Cloudflare credentials remain server-side. Free-plan quota exhaustion must return a clear unavailable state; do not upgrade to a paid plan or silently route to a billable provider.
3. Colab and Kaggle notebooks remain manual, user-operated, tokenless experiments. They are not production APIs or background workers and are not connected as a hidden Render backend.
4. Any future provider adapter must use an officially supported interface and comply with that provider's rules. No hidden remote-control tunnel, public inference server, session rotation, or quota bypass.
5. Local device mode, if later implemented, talks from the user's browser to a separately installed local companion service bound to loopback only. It must not route through Render.
6. The companion service validates browser Origin, binds only to loopback, uses a per-install pairing secret, rejects arbitrary destination URLs, enforces request/body/time limits, and exposes no filesystem browsing or shell execution.
7. If the selected runtime is unavailable, show setup instructions and a clear unavailable state. Never silently fall back to a billable API.

## Hardware and zero-cost reality

- Local inference avoids per-generation API charges, but uses electricity, storage, RAM, and GPU/CPU.
- Wan2.1's published 1.3B text-to-video configuration reports approximately 8.19 GB VRAM. A typical phone or a low-memory server cannot run it at useful speed.
- Model downloads are large and require an initial internet connection.
- Free notebook GPU access is quota-limited, not guaranteed, and may be unavailable.
- The current GHOST AI Render deployment cannot host these models at zero cost.
- The user's current phone-only environment is not a practical host for these image/video/music foundation models. Do not imply otherwise.

## Security and privacy requirements

- Never ask for or store third-party API tokens for local mode.
- Never expose a local engine port to the public internet.
- Never let a webpage send arbitrary URLs to the companion service (SSRF risk).
- Restrict any local companion service to loopback, explicit GHOST AI origins, a pairing secret, strict CORS, and bounded job queues.
- Do not execute arbitrary workflow files or plugin code uploaded by users.
- Enforce per-user ownership for any cloud Library upload and apply existing file validation and quotas.
- Provide cancellation, timeout, and resource limits; do not run jobs in the web request process.

## Release gates

- [ ] Kaggle image pilot completes manually and saves a reproducible run manifest.
- [ ] License review for source code, model weights, VAE/text encoders, LoRAs, and dependencies separately.
- [ ] Video workflow smoke test on supported GPU hardware.
- [ ] Music checkpoint license confirmation before enabling any music generation mode.
- [ ] Any local companion service passes security review and tests.
- [ ] UI never silently invokes a hosted/billable provider.
- [ ] In-chat image generation passes authenticated API, Library persistence, free-quota exhaustion, and mobile-browser smoke tests.
- [ ] Confirm the Cloudflare account remains on Workers Free and no paid overage or upgrade is enabled.
- [ ] Documentation clearly states supported hardware, disk requirements, notebook quotas, and expected local resource usage.

## Current status

### ChatGPT-style in-chat image generation — implemented on branch, pending verification

- The chat composer has a **Create image** action in its attachment menu.
- Image prompts call the existing authenticated `POST /api/images/generate` route using FLUX.1 Schnell.
- Generated images are persisted to the authenticated user's Library, previewed inline in the chat, and can be downloaded from the preview.
- Image previews are scoped to the active conversation and released when the conversation changes or the chat view unmounts.
- The UI reports provider/setup failures and does not fall back to another provider.
- This implementation requires `GHOST_IMAGE_CLOUDFLARE_ACCOUNT_ID`, `GHOST_IMAGE_CLOUDFLARE_API_TOKEN`, and the persistent Library database to be configured server-side.
- CI run #1329 passed TypeScript validation, unit/API tests, and the production build for the image UI code commit. The separate PostgreSQL integration job was still running at the time of this update; a production smoke test with real Cloudflare credentials remains outstanding.

### Colab image pilot — successful manual run

The saved execution output in `notebooks/colab_image_generation_pilot.ipynb` records a completed one-image inference run:
- GPU: NVIDIA Tesla T4; reported VRAM: 14.56 GiB; CUDA available before and after dependency installation.
- Runtime: Python 3.13.18; PyTorch 2.14.1+cu130.
- Model: `segmind/tiny-sd`; model load completed.
- Output: 512 × 512 RGB PNG; saved as `ghost_ai_pilot.png`.
- Generation: 20 inference steps; reported generation time: 4.91 seconds.
- Seed: `20261214`.
- Inference API token: not used; public model weights were downloaded from Hugging Face.
- The notebook code creates `run_manifest.json` and packages it with the PNG in `notebooks/ghost_ai_pilot.zip`.

These values are taken from the notebook's saved cell outputs and source. The ZIP archive has been committed, but its PNG and JSON contents have not yet been independently extracted and inspected here. The recorded result is a successful manual experiment, not a repeatability benchmark.

### Remaining state

- Kaggle pilot remains unverified because the earlier session had no GPU attached.
- The Colab run has a known package-resolver mismatch with preinstalled Gradio requirements; Diffusers inference nevertheless completed in the saved run. See the dependency notes above.
- No persistent GPU host or background inference worker is live. The in-chat path uses Cloudflare Workers AI's quota-limited hosted inference, not a GPU running on Render.
- Cloudflare Workers AI Free currently includes 10,000 Neurons/day. Requests beyond the Workers Free allocation fail; paid usage is not enabled by this implementation. See the provider pricing reference above.
- The Colab notebook is a user-operated experiment only; provider limits and availability apply.
