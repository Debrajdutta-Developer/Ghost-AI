# Independent reviewer reproduction guide

## Purpose and limits

This guide describes how to reproduce the repository-level checks for a specific GHOST AI commit. It is not a penetration test, independent audit, certification, production-readiness approval or authorization to operate.

Run all commands against a fresh checkout and disposable local resources. Never use production credentials, production databases, real institutional identity-provider settings or a live external audit-anchor endpoint for this procedure.

## 1. Record the exact revision

Choose the commit SHA supplied for review, then:

```bash
git clone https://github.com/Debrajdutta-Developer/Ghost-AI.git
cd Ghost-AI
git checkout --detach <REVIEW_COMMIT_SHA>
git rev-parse HEAD
```

Record the full output of `git rev-parse HEAD` in the review notes. Do not silently review the moving `main` branch.

## 2. Required local tools

- Node.js 22.18.0 or a compatible later 22.x release
- npm compatible with the installed Node.js release
- Python 3.12
- For live database integration only: Docker with PostgreSQL 16 image support, or an isolated PostgreSQL 16 instance that can be discarded after testing

Record tool versions:

```bash
node --version
npm --version
python --version
docker --version
```

The Docker command is only required for the disposable PostgreSQL procedure below.

## 3. TypeScript, unit/API tests and production build

From the repository root:

```bash
npm install --no-package-lock
npm run lint
npm test
npm run build
```

These commands validate TypeScript, run the configured unit/API test suite and produce the frontend production build. The PostgreSQL repository integration test is registered in the test suite but safely skips when its dedicated test database URL is absent. A successful ordinary `npm test` without a database must not be described as live PostgreSQL integration evidence.

The CI workflow is the canonical source for the exact dependency installation and job configuration used by GitHub Actions: `.github/workflows/ci.yml`.

## 4. Python learning prototype

From the repository root:

```bash
cd ghost-ai
python -m pip install -e ".[dev]"
pytest
python -m ghost_ai.learning.cli train \
  --dataset data/synthetic_learning.jsonl \
  --output /tmp/ghost-ai-student-candidate.json
python -m ghost_ai.learning.cli manifest \
  --dataset data/synthetic_learning.jsonl \
  --output /tmp/ghost-ai-dataset-manifest.json
python -m ghost_ai.learning.cli pipeline \
  --dataset data/synthetic_learning.jsonl \
  --output-dir /tmp/ghost-ai-learning-pipeline
```

Inspect the generated reports and confirm that outputs remain candidate artifacts. These experiments do not create a generative language model, train the production chat system or authorize model release.

## 5. Live PostgreSQL integration (disposable database only)

The supported reproducible live-database evidence is the dedicated `postgres-approval-integration` job in `.github/workflows/ci.yml`. It uses an ephemeral PostgreSQL 16 service, a migration identity, and a separate restricted runtime login. It applies the migration, runs the read-only privilege/audit-chain preflight, executes the live repository integration test, creates and verifies a custom-format backup, restores into a clean database, and repeats preflight and integration checks.

Prefer rerunning that CI job on the exact review commit. If reproducing locally, copy the workflow's PostgreSQL 16 setup and role separation into an isolated disposable environment. Do not point these commands at a production or shared database.

The migration runner requires certificate-verified TLS except for the explicit test-only loopback exception. That exception is valid only when all of these are true: `NODE_ENV=test`, `GHOST_APPROVAL_ALLOW_LOCAL_PLAINTEXT=true`, and the database host is loopback. Never set the exception for a remote host.

Relevant commands after provisioning the disposable database and roles exactly as the workflow specifies:

```bash
npm run db:migrate:approval
npm run db:preflight:approval
npx tsx --test src/lib/security/postgres-approval-repository.integration.test.ts
```

For the restored database, set the preflight and integration test URLs to the restored database while retaining the restricted runtime login, then repeat both checks. The workflow is authoritative for the exact environment variable names and sequence.

The preflight is read-only. It verifies the required tables, runtime privileges and persisted audit-chain integrity. It does not certify production database configuration or recovery objectives.

## 6. External anchor verification

Unit tests exercise the signed receipt verification contract with generated test keys. They do not contact or certify a real external provider. Do not configure a production anchor endpoint or real signing key as part of a reviewer reproduction run.

A valid Ed25519 receipt signature demonstrates possession of the pinned test signing key for the signed payload. It does not establish immutable/WORM retention, independent administration, provider trustworthiness, key custody or operational durability.

## 7. Evidence to retain

For the exact reviewed commit, record:

- full commit SHA and review date;
- tool versions and operating environment;
- commands executed and exit status;
- CI workflow run URL and per-job result;
- whether the PostgreSQL job used an ephemeral PostgreSQL 16 instance;
- relevant test output and any skipped tests;
- findings with severity, evidence, reproduction steps and retest status;
- explicit exclusions and residual risks.

Do not attach bearer tokens, passwords, private keys, real tenant identifiers, personal data, confidential institutional details or unredacted environment files.

## 8. Interpretation

A green CI run demonstrates that the configured automated checks passed for that exact commit and CI environment. It does not prove absence of vulnerabilities or substitute for independent code review, penetration testing, production identity-provider review, production database hardening, external anchor assurance, backup/PITR drills, approved RPO/RTO or operational sign-off.

No privileged cybersecurity action runner is enabled. Approval consumption remains a recorded state transition and reports `execution: not_performed`.
