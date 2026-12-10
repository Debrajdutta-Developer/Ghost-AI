# Personal Cloud-Mesh AI-OS — Project Dossier

**Working category:** Personal Cloud-Mesh AI-OS  
**Positioning:** Consumer BYOC (Bring Your Own Cloud) / Liquid AI Operating System  
**Parent repository:** [GHOST AI](https://github.com/Debrajdutta-Developer/Ghost-AI)  
**Status:** Architecture and documentation foundation; no Cloud-Mesh runtime implementation has started.

## Purpose

This folder is the durable source of truth for the Cloud-Mesh initiative. It is written for future ChatGPT sessions, coding agents, reviewers, and contributors so work can resume without relying on chat history.

The product is a **Cloud Conductor**, not a centralized cloud landlord. It coordinates services explicitly authorized by the user, while the user retains control of provider accounts, data, permissions, and consequential actions.

## Read order — mandatory for every new AI/coding session

1. [AI_HANDOFF.md](AI_HANDOFF.md) — session rules and mandatory workflow.
2. [CURRENT_STATE.md](CURRENT_STATE.md) — verified state of GitHub, Render, Neon, open PRs, and known gaps.
3. [ARCHITECTURE.md](ARCHITECTURE.md) — target system design and integration boundary with existing GHOST AI.
4. [DECISIONS.md](DECISIONS.md) — accepted architectural decisions and rejected shortcuts.
5. [ROADMAP.md](ROADMAP.md) — phased 30-day MVP plan.
6. [MVP_ACCEPTANCE.md](MVP_ACCEPTANCE.md) — measurable release criteria.
7. [IMPLEMENTATION_LOG.md](IMPLEMENTATION_LOG.md) — chronological record of completed and incomplete work.

Also read the parent repository's [docs/PROJECT_STATE.md](../PROJECT_STATE.md) before changing existing GHOST AI code.

## Non-negotiable principles

- Inspect live GitHub, Render, and Neon state before each implementation session.
- Do not assume an open PR is merged or deployed.
- Do not change production database schemas, Render settings, environment variables, or deploy without explicit user approval.
- Never place OAuth tokens, API keys, passwords, or private connection strings in Git, docs, logs, browser storage, or model prompts.
- Never claim a security scan, test, deployment, or backup succeeded without checking its actual result.
- Keep existing GHOST AI research-intelligence capabilities intact. Cloud-Mesh is an additive capability module, not a replacement.
- Keep the existing GHOST AI chat composer and chat UI unchanged unless the user explicitly requests a redesign.
- Prefer free tiers, but treat quotas, suspensions, and provider policies as variable constraints—not unlimited infrastructure.
- All security workflows are defensive and authorized only.

## Current phase

**Phase 0 — repository, hosting, and database inspection completed.**  
**Next:** review this dossier, then implement the smallest isolated foundation on a feature branch. No production changes are authorized by this documentation task.


## Revised Architecture v1.1 — authoritative documents

- [REVISED_ARCHITECTURE_V1.1.md](REVISED_ARCHITECTURE_V1.1.md) — full target architecture and security boundaries.
- [DECISIONS_V1.1.md](DECISIONS_V1.1.md) — webhook verification, Better Auth lifecycle, protected deploy secrets, idempotency, quotas, rollback, admin RBAC, and Drive backup decisions.
- [ROADMAP_V1.1.md](ROADMAP_V1.1.md) — revised 30-day delivery sequence.
- [MVP_ACCEPTANCE_V1.1.md](MVP_ACCEPTANCE_V1.1.md) — measurable release gates.

These v1.1 files supersede earlier v1.0 architecture/roadmap/acceptance wording where they differ. The target architecture is not yet implemented.
