# Cloud-Mesh Automatic Backup and Restore Validation

**Status:** Server-side Cloud-Mesh snapshot export, versioned Google Drive backup retention, and owner-bound restore validation are implemented. Applying a restore to a live database is intentionally not enabled.

## Create a backup

Authenticated route: `POST /api/v1/backups/google-drive`

Request body:
```json
{ "confirm": true, "grantId": "..." }
```

The client cannot supply snapshot data. The Worker exports it directly from Neon inside a read-only transaction with the authenticated owner ID set as the transaction-local RLS identity.

## Exported datasets

- Cloud-Mesh tasks.
- Task lifecycle events, without free-form event metadata.
- GitHub Actions security-gate run metadata.
- Minimal execution audit events.

## Excluded datasets

- Provider grants and encrypted provider credentials.
- OAuth pending states and PKCE verifiers.
- Idempotency records and stored operation results.
- Any provider access or refresh tokens.

Users must reconnect providers after restoring application data. Idempotency state is deliberately not restored, so a restored task history cannot replay an old provider write.

## Limits and retention

- Maximum 1,000 tasks and 1,000 security-gate runs.
- Maximum 5,000 task events and 5,000 execution audit events.
- Maximum serialized snapshot size: 950 KB before upload.
- Google Drive file size limit: 1 MB.
- Versioned backups are owner-bound through private Drive app properties.
- The newest five app-created backups are retained; older app-created backups are pruned when the Drive listing/deletion calls succeed.

## Validate a backup before a restore

Authenticated route: `POST /api/v1/backups/google-drive/validate`

Request body:
```json
{ "confirm": true, "grantId": "...", "fileId": "..." }
```

The Worker verifies the file is a Ghost AI backup created by this OAuth app, checks the owner binding, schema version, dataset limits, row shapes, task-event references, identifiers and statuses. It returns validation counts only.

**This endpoint does not modify the database.** A full restore/apply workflow remains disabled until a separate transactional import plan, conflict policy, backup-before-restore guard and rollback/recovery test suite are implemented.
