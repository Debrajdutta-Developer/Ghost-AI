# Zero-Cost Local Media Generation — Integration Plan

## Goal

Offer image, video, and music generation without API tokens, per-request provider billing, or hidden hosted inference charges. The only technically honest zero-cost path is local inference on hardware controlled by the user. GHOST AI must not silently proxy generation to a paid cloud service.

This document is an implementation boundary and integration plan, not a claim that generation is already live.

## Important deployment constraint

The production GHOST AI web app runs on Render. Render's ordinary web instance is not a GPU inference host, and a browser user's localhost is not reachable from the Render server. Therefore:
- Do not point the hosted backend at localhost and claim that it reaches the user's computer.
- Do not ship public shared inference endpoints as free forever; they can impose quotas, disappear, or charge later.
- Do not download multi-gigabyte model weights into the web deployment image.
- Do not make the user supply Cloudflare, Hugging Face, or other provider API tokens for the local mode.
- The UI must clearly distinguish Local (no API token) from Hosted provider (may cost money).

## Candidate open-source projects

| Capability | Project | Upstream | License / caveat | Intended integration |
|---|---|---|---|---|
| Image workflow runtime | ComfyUI | https://github.com/Comfy-Org/ComfyUI | GPL-3.0; preserve notices and review distribution obligations | Local companion runtime; call its documented workflow API |
| Video model | Wan2.1 | https://github.com/Wan-Video/Wan2.1 | Apache-2.0 repository; model weights and dependencies must be checked individually | Optional ComfyUI workflow; 1.3B T2V is the lightest listed variant but still reports about 8.19 GB VRAM |
| Music model candidate | AudioCraft / MusicGen | https://github.com/facebookresearch/audiocraft | Code MIT, but published model weights are CC-BY-NC-4.0; non-commercial only | Do not enable in a commercial generation service; consider only for personal/non-commercial local mode after explicit acknowledgement |
| Music model candidate | ACE-Step | https://github.com/ACE-Music/ACE-Step | Repository code license and model-weight license are separate; verify exact checkpoint terms before enabling | Candidate only; no checkpoint is approved by this document |

No upstream repository should be copied wholesale into this codebase. Integrate through documented APIs or a separately installed local companion process, retain attribution and license notices, pin versions, and scan dependencies.

## Target architecture

1. GHOST AI web UI exposes a provider selector: Local device / Hosted provider.
2. Local device talks from the user's browser to a separately installed local companion service bound to loopback only. It must not route through Render.
3. The companion service exposes a small versioned API for image, video, and music jobs and adapts to the selected local engine (ComfyUI, Wan2.1 workflow, or an approved music runtime).
4. The companion service validates browser Origin, binds only to loopback, uses a per-install pairing secret, rejects arbitrary destination URLs, enforces request/body/time limits, and exposes no filesystem browsing or shell execution.
5. The UI polls job status and downloads completed media. Saving to the cloud Library is optional and clearly warns that upload uses the user's storage quota.
6. If the local runtime is unavailable, show setup instructions and a clear unavailable state. Never silently fall back to a billable API.

## Hardware and zero-cost reality

- Local inference avoids per-generation API charges, but uses the user's electricity, storage, RAM, and GPU/CPU.
- Wan2.1's published 1.3B text-to-video configuration reports approximately 8.19 GB VRAM. A typical phone or a low-memory server cannot run it at useful speed.
- Model downloads are large and require an initial internet connection.
- The current GHOST AI Render deployment cannot host these models at zero cost.
- The user's current phone-only environment is not a practical host for these image/video/music foundation models. Do not imply otherwise.

## Security and privacy requirements

- Never ask for or store third-party API tokens for local mode.
- Never expose a local engine port to the public internet.
- Never let a webpage send arbitrary URLs to the companion service (SSRF risk).
- Restrict the companion service to loopback, explicit GHOST AI origins, a pairing secret, strict CORS, and bounded job queues.
- Do not execute arbitrary workflow files or plugin code uploaded by users.
- Enforce per-user ownership for any cloud Library upload and apply existing file validation and quotas.
- Provide cancellation, timeout, and resource limits; do not run jobs in the web request process.

## Release gates

- [ ] License review for source code, model weights, VAE/text encoders, LoRAs, and dependencies separately.
- [ ] Local companion service security review and tests.
- [ ] Image workflow smoke test on supported local GPU hardware.
- [ ] Video workflow smoke test on supported local GPU hardware.
- [ ] Music checkpoint license confirmation before enabling any music generation mode.
- [ ] Browser-to-loopback connectivity and CORS tests on desktop browsers.
- [ ] UI never silently invokes a hosted/billable provider.
- [ ] Documentation clearly states supported hardware, disk requirements, and expected local resource usage.

## Current status

Planning only. This document does not add a running inference service, download model weights, or enable media generation. The existing Cloudflare image adapter remains a separate optional hosted provider and may incur usage charges.
