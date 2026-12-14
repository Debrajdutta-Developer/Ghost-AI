-- SECURITY DEFINER functions must never be executable by PUBLIC.
-- The Worker uses the restricted ghost_approval_runtime database role.
REVOKE ALL ON FUNCTION cloud_mesh.consume_oauth_state(text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION cloud_mesh.bind_security_gate_run(text, bigint, text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION cloud_mesh.get_security_gate_run_by_id(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION cloud_mesh.record_security_gate_verification(bigint, boolean, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ghost_approval_runtime') THEN
    GRANT EXECUTE ON FUNCTION cloud_mesh.consume_oauth_state(text, timestamptz) TO ghost_approval_runtime;
    GRANT EXECUTE ON FUNCTION cloud_mesh.bind_security_gate_run(text, bigint, text, bigint) TO ghost_approval_runtime;
    GRANT EXECUTE ON FUNCTION cloud_mesh.get_security_gate_run_by_id(bigint) TO ghost_approval_runtime;
    GRANT EXECUTE ON FUNCTION cloud_mesh.record_security_gate_verification(bigint, boolean, text, text) TO ghost_approval_runtime;
  END IF;
END;
$$;
