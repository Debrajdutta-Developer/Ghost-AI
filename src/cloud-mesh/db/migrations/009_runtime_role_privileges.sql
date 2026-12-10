-- Grant the restricted Cloud-Mesh Worker roles only the schema/table/function
-- privileges required by the API. Row-level security remains enabled and enforced
-- on owner-scoped tables; neither role receives BYPASSRLS.
DO $$
DECLARE
  runtime_role text;
BEGIN
  FOREACH runtime_role IN ARRAY ARRAY['ghost_ai_source_runtime', 'ghost_approval_runtime']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = runtime_role) THEN
      EXECUTE format('GRANT USAGE ON SCHEMA cloud_mesh TO %I', runtime_role);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA cloud_mesh TO %I', runtime_role);
      EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA cloud_mesh TO %I', runtime_role);
      EXECUTE format('GRANT EXECUTE ON FUNCTION cloud_mesh.consume_oauth_state(text, timestamptz) TO %I', runtime_role);
      EXECUTE format('GRANT EXECUTE ON FUNCTION cloud_mesh.bind_security_gate_run(text, bigint, text, bigint) TO %I', runtime_role);
      EXECUTE format('GRANT EXECUTE ON FUNCTION cloud_mesh.get_security_gate_run_by_id(bigint) TO %I', runtime_role);
      EXECUTE format('GRANT EXECUTE ON FUNCTION cloud_mesh.record_security_gate_verification(bigint, boolean, text, text) TO %I', runtime_role);
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES IN SCHEMA cloud_mesh GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I',
        runtime_role
      );
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES IN SCHEMA cloud_mesh GRANT USAGE, SELECT ON SEQUENCES TO %I',
        runtime_role
      );
    END IF;
  END LOOP;
END;
$$;
