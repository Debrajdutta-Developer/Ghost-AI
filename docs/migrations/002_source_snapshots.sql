-- GHOST AI immutable source snapshot storage.
-- Apply with a schema-owner identity. The application runtime should receive only
-- INSERT/SELECT privileges through a DBA-managed NOLOGIN role.

CREATE TABLE IF NOT EXISTS ghost_source_snapshots (
  source_id TEXT NOT NULL CHECK (length(source_id) BETWEEN 1 AND 120),
  version INTEGER NOT NULL CHECK (version >= 1),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 240),
  locator TEXT NOT NULL CHECK (length(locator) BETWEEN 1 AND 2048),
  publisher TEXT,
  published_at TIMESTAMPTZ,
  retrieved_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  rights_basis TEXT NOT NULL CHECK (length(rights_basis) BETWEEN 1 AND 500),
  content_sha256 CHAR(64) NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, version),
  CHECK (expires_at > retrieved_at)
);

CREATE INDEX IF NOT EXISTS ghost_source_snapshots_locator_idx
  ON ghost_source_snapshots (locator);

CREATE INDEX IF NOT EXISTS ghost_source_snapshots_expiry_idx
  ON ghost_source_snapshots (expires_at);

CREATE OR REPLACE FUNCTION ghost_reject_source_snapshot_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('ghost.source_retention_purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'ghost_source_snapshots is append-only; use retention maintenance for expiry deletion';
END;
$$;

DROP TRIGGER IF EXISTS ghost_source_snapshots_no_update ON ghost_source_snapshots;
CREATE TRIGGER ghost_source_snapshots_no_update
  BEFORE UPDATE OR DELETE ON ghost_source_snapshots
  FOR EACH ROW EXECUTE FUNCTION ghost_reject_source_snapshot_mutation();

DROP TRIGGER IF EXISTS ghost_source_snapshots_no_truncate ON ghost_source_snapshots;
CREATE TRIGGER ghost_source_snapshots_no_truncate
  BEFORE TRUNCATE ON ghost_source_snapshots
  FOR EACH STATEMENT EXECUTE FUNCTION ghost_reject_source_snapshot_mutation();

CREATE OR REPLACE FUNCTION ghost_purge_expired_source_snapshots()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  PERFORM set_config('ghost.source_retention_purge', 'on', true);
  DELETE FROM ghost_source_snapshots
  WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON TABLE ghost_source_snapshots FROM PUBLIC;
REVOKE ALL ON FUNCTION ghost_purge_expired_source_snapshots() FROM PUBLIC;

-- Pre-create a DBA-managed NOLOGIN runtime role and grant only SELECT/INSERT.
-- GRANT SELECT, INSERT ON ghost_source_snapshots TO ghost_source_runtime;
-- Grant the purge function only to a separately controlled maintenance role:
-- GRANT EXECUTE ON FUNCTION ghost_purge_expired_source_snapshots() TO ghost_source_maintenance;
-- Do not grant UPDATE, DELETE, TRUNCATE, trigger management, or DDL privileges
-- to the runtime role.
