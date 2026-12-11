# GHOST AI — Feature Documentation

This folder is the canonical product feature register for GHOST AI. It separates verified implementation from partial foundations and future product requirements.

## Read in this order

1. [Feature catalog](FEATURE_CATALOG.md) — product vision and complete feature inventory.
2. [Implementation status](IMPLEMENTATION_STATUS.md) — what exists, what is partial, and what is not built.
3. [Delivery backlog](DELIVERY_BACKLOG.md) — ordered engineering work, dependencies, and acceptance criteria.
4. [Architecture principles](ARCHITECTURE_PRINCIPLES.md) — non-negotiable product, privacy, safety, and infrastructure rules.

## Status vocabulary

- **DONE** — present in the repository or infrastructure and verified by a test, inspection, or migration record.
- **PARTIAL** — some code or schema exists, but integration, production configuration, or end-to-end validation remains.
- **BLOCKED** — cannot proceed until an external account, credential, infrastructure resource, or explicit owner action exists.
- **PLANNED** — approved product direction; implementation has not been demonstrated.
- **NOT STARTED** — no implementation evidence found.

A feature is not DONE merely because it appears in a roadmap, README, UI mock, or architecture proposal. Deployment status and code status are tracked separately.

## Project boundary

GHOST AI is the first application in The Ghost ecosystem. GHOST OS is a separate Linux-based platform track and remains design/roadmap-only until the AI application reaches its milestones. Nexus is a separate project and is not part of this feature register.

## Update rule

Whenever code, infrastructure, or product scope changes, update the relevant feature status and acceptance checklist in the same pull request. Record evidence (file paths, tests, migration IDs, deployment SHA, or verified endpoint) and the date. Never put credentials, tokens, private keys, database URLs, or secret values in this folder.
