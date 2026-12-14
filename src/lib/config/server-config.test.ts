import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ConfigurationError,
  DEFAULT_FREEMODEL_BASE_URL,
  DEFAULT_GEMINI_MODEL,
  loadServerConfig,
} from './server-config';

test('selects gemini provider by default with backward-compatible default model', () => {
  const cfg = loadServerConfig({
    GEMINI_API_KEY: 'test-gemini-secret',
  });

  assert.equal(cfg.aiProvider, 'gemini');
  assert.equal(cfg.aiModel, DEFAULT_GEMINI_MODEL);
  assert.equal(cfg.geminiApiKey, 'test-gemini-secret');
  assert.equal(cfg.freeModelApiKey, undefined);
  assert.equal(cfg.freeModelDefaultApiKey, undefined);
  assert.equal(cfg.freeModelAdvancedApiKey, undefined);
  assert.equal(cfg.freeModelDefaultApiKey, undefined);
  assert.equal(cfg.freeModelAdvancedApiKey, undefined);
  assert.equal(cfg.freeModelBaseUrl, DEFAULT_FREEMODEL_BASE_URL);
});

test('selects freemodel provider and requires explicit GHOST_AI_MODEL without hardcoding a model ID', () => {
  const withoutModel = loadServerConfig({
    GHOST_AI_PROVIDER: 'freemodel',
    FREEMODEL_API_KEY: 'fm-live-test-key',
  });

  assert.equal(withoutModel.aiProvider, 'freemodel');
  assert.equal(withoutModel.aiModel, '');
  assert.equal(withoutModel.aiComplexModel, 'gpt-6.2-astra');
  assert.equal(withoutModel.freeModelApiKey, 'fm-live-test-key');
  assert.equal(withoutModel.freeModelDefaultApiKey, 'fm-live-test-key');
  assert.equal(withoutModel.freeModelAdvancedApiKey, 'fm-live-test-key');

  const withModel = loadServerConfig({
    GHOST_AI_PROVIDER: 'freemodel',
    GHOST_AI_MODEL: 'gpt-6-luna',
    FREEMODEL_API_KEY: 'fm-live-test-key',
    GHOST_MIN_REPLICATIONS_FOR_DISCOVERY: '2',
    GHOST_SANDBOX_MODE: 'strict',
    NODE_ENV: 'production',
  });

  assert.equal(withModel.aiProvider, 'freemodel');
  assert.equal(withModel.aiModel, 'gpt-6-luna');
  assert.equal(withModel.aiComplexModel, 'gpt-6.2-astra');
  assert.equal(withModel.freeModelDefaultApiKey, 'fm-live-test-key');
  assert.equal(withModel.freeModelAdvancedApiKey, 'fm-live-test-key');
  assert.equal(withModel.sandboxMode, 'strict');
  assert.equal(withModel.minReplicationsForDiscovery, 2);
  assert.equal(withModel.nodeEnv, 'production');
});

test('ignores placeholder API key values in environment variables', () => {
  const cfg = loadServerConfig({
    GEMINI_API_KEY: 'YOUR_GEMINI_API_KEY',
    FREEMODEL_API_KEY: 'YOUR_FREEMODEL_API_KEY',
    FREEMODEL_DEFAULT_API_KEY: 'YOUR_FREEMODEL_DEFAULT_API_KEY',
    FREEMODEL_ADVANCED_API_KEY: 'YOUR_FREEMODEL_ADVANCED_API_KEY',
  });

  assert.equal(cfg.geminiApiKey, undefined);
  assert.equal(cfg.freeModelApiKey, undefined);
});

test('rejects invalid GHOST_AI_PROVIDER and non-https FREEMODEL_BASE_URL', () => {
  assert.throws(
    () => loadServerConfig({ GHOST_AI_PROVIDER: 'unsupported-vendor' }),
    ConfigurationError,
  );

  assert.throws(
    () => loadServerConfig({ FREEMODEL_BASE_URL: 'http://freemodel.in/v1' }),
    ConfigurationError,
  );
});


test('supports separate FreeModel default and advanced keys without mixing them', () => {
  const cfg = loadServerConfig({
    GHOST_AI_PROVIDER: 'freemodel',
    FREEMODEL_DEFAULT_API_KEY: 'fm-default-test',
    FREEMODEL_ADVANCED_API_KEY: 'fm-advanced-test',
  });
  assert.equal(cfg.freeModelDefaultApiKey, 'fm-default-test');
  assert.equal(cfg.freeModelAdvancedApiKey, 'fm-advanced-test');
  assert.equal(cfg.freeModelApiKey, 'fm-default-test');
});


test('institutional authorization remains disabled when no IdP settings are supplied', () => {
  const cfg = loadServerConfig({});
  assert.equal(cfg.institutionalAuthEnabled, false);
  assert.deepEqual(cfg.institutionalTenantAllowlist, []);
});

test('institutional authorization requires complete HTTPS introspection configuration', () => {
  assert.throws(() => loadServerConfig({
    GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://id.example.test/introspect',
  }), ConfigurationError);

  assert.throws(() => loadServerConfig({
    GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'http://id.example.test/introspect',
    GHOST_INSTITUTIONAL_CLIENT_ID: 'client',
    GHOST_INSTITUTIONAL_CLIENT_SECRET: 'secret',
    GHOST_INSTITUTIONAL_ISSUER: 'https://id.example.test/',
    GHOST_INSTITUTIONAL_AUDIENCE: 'ghost-ai',
    GHOST_INSTITUTIONAL_TENANT_ALLOWLIST: 'tenant-a',
    GHOST_INSTITUTIONAL_AUDIT_URL: 'https://audit.example.test/events',
    GHOST_INSTITUTIONAL_AUDIT_TOKEN: 'audit-test-token',
  }), ConfigurationError);
});

test('loads complete institutional authorization settings into server-only configuration', () => {
  const cfg = loadServerConfig({
    GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://id.example.test/introspect',
    GHOST_INSTITUTIONAL_CLIENT_ID: 'client-id',
    GHOST_INSTITUTIONAL_CLIENT_SECRET: 'client-secret',
    GHOST_INSTITUTIONAL_ISSUER: 'https://id.example.test/',
    GHOST_INSTITUTIONAL_AUDIENCE: 'ghost-ai-api',
    GHOST_INSTITUTIONAL_TENANT_ALLOWLIST: 'tenant-a, tenant-b',
    GHOST_INSTITUTIONAL_AUDIT_URL: 'https://audit.example.test/events',
    GHOST_INSTITUTIONAL_AUDIT_TOKEN: 'audit-test-token',
  });
  assert.equal(cfg.institutionalAuthEnabled, true);
  assert.deepEqual(cfg.institutionalTenantAllowlist, ['tenant-a', 'tenant-b']);
  assert.equal(cfg.institutionalClientSecret, 'client-secret');
});


test('rejects non-HTTPS institutional issuers and credential-bearing introspection URLs', () => {
  const common = {
    GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://id.example.test/introspect',
    GHOST_INSTITUTIONAL_CLIENT_ID: 'client',
    GHOST_INSTITUTIONAL_CLIENT_SECRET: 'secret',
    GHOST_INSTITUTIONAL_AUDIENCE: 'ghost-ai-api',
    GHOST_INSTITUTIONAL_TENANT_ALLOWLIST: 'tenant-a',
  };
  assert.throws(() => loadServerConfig({
    ...common,
    GHOST_INSTITUTIONAL_ISSUER: 'http://id.example.test/',
  }), ConfigurationError);
  assert.throws(() => loadServerConfig({
    ...common,
    GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://user:pass@id.example.test/introspect',
    GHOST_INSTITUTIONAL_ISSUER: 'https://id.example.test/',
  }), ConfigurationError);
});


test('institutional access stays disabled unless an HTTPS audit service is configured', () => {
  const base = {
    GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://id.example.test/introspect',
    GHOST_INSTITUTIONAL_CLIENT_ID: 'client',
    GHOST_INSTITUTIONAL_CLIENT_SECRET: 'secret',
    GHOST_INSTITUTIONAL_ISSUER: 'https://id.example.test/',
    GHOST_INSTITUTIONAL_AUDIENCE: 'ghost-ai-api',
    GHOST_INSTITUTIONAL_TENANT_ALLOWLIST: 'tenant-a',
  };
  assert.throws(() => loadServerConfig(base), ConfigurationError);
  assert.throws(() => loadServerConfig({
    ...base,
    GHOST_INSTITUTIONAL_AUDIT_URL: 'http://audit.example.test/events',
    GHOST_INSTITUTIONAL_AUDIT_TOKEN: 'audit-token',
  }), ConfigurationError);
  const withAudit = loadServerConfig({
    ...base,
    GHOST_INSTITUTIONAL_AUDIT_URL: 'https://audit.example.test/events',
    GHOST_INSTITUTIONAL_AUDIT_TOKEN: 'audit-token',
  });
  assert.equal(withAudit.institutionalAuthEnabled, true);
});


test('sample institutional placeholders cannot activate protected access', () => {
  assert.throws(() => loadServerConfig({
    GHOST_INSTITUTIONAL_INTROSPECTION_URL: 'https://identity.example.invalid/oauth2/introspect',
    GHOST_INSTITUTIONAL_CLIENT_ID: 'YOUR_SERVER_CLIENT_ID',
    GHOST_INSTITUTIONAL_CLIENT_SECRET: 'YOUR_SERVER_CLIENT_SECRET',
    GHOST_INSTITUTIONAL_ISSUER: 'https://identity.example.invalid/',
    GHOST_INSTITUTIONAL_AUDIENCE: 'ghost-ai-api',
    GHOST_INSTITUTIONAL_TENANT_ALLOWLIST: 'YOUR_APPROVED_TENANT_ID',
    GHOST_INSTITUTIONAL_AUDIT_URL: 'https://audit.example.invalid/events',
    GHOST_INSTITUTIONAL_AUDIT_TOKEN: 'YOUR_AUDIT_SERVICE_TOKEN',
  }), ConfigurationError);
});

test('validates optional PostgreSQL approval database URL', () => {
  const cfg = loadServerConfig({ GHOST_APPROVAL_DATABASE_URL: 'postgresql://ghost:secret@db.example.test:5432/ghost' });
  assert.equal(cfg.approvalDatabaseUrl, 'postgresql://ghost:secret@db.example.test:5432/ghost');
  assert.throws(() => loadServerConfig({ GHOST_APPROVAL_DATABASE_URL: 'https://db.example.test/ghost' }), ConfigurationError);
  assert.throws(() => loadServerConfig({ GHOST_APPROVAL_DATABASE_URL: 'postgresql://db.example.test/ghost#fragment' }), ConfigurationError);
});


test('requires a complete HTTPS external audit anchor configuration', () => {
  assert.throws(() => loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'https://anchor.example.test/heads',
  }), ConfigurationError);
  assert.throws(() => loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'http://anchor.example.test/heads',
    GHOST_APPROVAL_ANCHOR_TOKEN: 'anchor-token',
  }), ConfigurationError);
  assert.throws(() => loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'https://anchor.example.invalid/heads',
    GHOST_APPROVAL_ANCHOR_TOKEN: 'anchor-token',
  }), ConfigurationError);
  const cfg = loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'https://anchor.example.test/v1/heads',
    GHOST_APPROVAL_ANCHOR_TOKEN: 'anchor-token',
  });
  assert.equal(cfg.approvalAuditAnchorUrl, 'https://anchor.example.test/v1/heads');
  assert.equal(cfg.approvalAuditAnchorToken, 'anchor-token');
});


test('requires a complete HTTPS external audit anchor configuration', () => {
  assert.throws(() => loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'https://anchor.example.test/heads',
  }), ConfigurationError);
  assert.throws(() => loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'http://anchor.example.test/heads',
    GHOST_APPROVAL_ANCHOR_TOKEN: 'anchor-token',
  }), ConfigurationError);
  assert.throws(() => loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'https://anchor.example.invalid/heads',
    GHOST_APPROVAL_ANCHOR_TOKEN: 'anchor-token',
  }), ConfigurationError);
  const cfg = loadServerConfig({
    GHOST_APPROVAL_ANCHOR_URL: 'https://anchor.example.test/v1/heads',
    GHOST_APPROVAL_ANCHOR_TOKEN: 'anchor-token',
  });
  assert.equal(cfg.approvalAuditAnchorUrl, 'https://anchor.example.test/v1/heads');
  assert.equal(cfg.approvalAuditAnchorToken, 'anchor-token');
});


test('source retrieval is disabled by default and requires an operator rights-basis statement', () => {
  const disabled = loadServerConfig({});
  assert.deepEqual(disabled.sourceAllowedHosts, []);
  assert.equal(disabled.sourceRightsBasis, '');

  assert.throws(() => loadServerConfig({
    GHOST_SOURCE_ALLOWED_HOSTS: 'www.nist.gov',
  }), ConfigurationError);

  const enabled = loadServerConfig({
    GHOST_SOURCE_ALLOWED_HOSTS: 'www.nist.gov, data.example.org, www.nist.gov',
    GHOST_SOURCE_RIGHTS_BASIS: 'Public access reviewed by the operator; redistribution not permitted.',
  });
  assert.deepEqual(enabled.sourceAllowedHosts, ['www.nist.gov', 'data.example.org']);
  assert.match(enabled.sourceRightsBasis, /reviewed/);
});

test('source retrieval configuration rejects wildcards, URLs, invalid hostnames and excessive hosts', () => {
  const rights = 'Reviewed public access; no redistribution.';
  for (const invalid of ['*.example.org', 'https://example.org', 'localhost', '127.0.0.1', 'example.org:443']) {
    assert.throws(() => loadServerConfig({
      GHOST_SOURCE_ALLOWED_HOSTS: invalid,
      GHOST_SOURCE_RIGHTS_BASIS: rights,
    }), ConfigurationError);
  }
  assert.throws(() => loadServerConfig({
    GHOST_SOURCE_ALLOWED_HOSTS: Array.from({ length: 21 }, (_, i) => `host${i}.example.org`).join(','),
    GHOST_SOURCE_RIGHTS_BASIS: rights,
  }), ConfigurationError);
});


test('validates optional source snapshot PostgreSQL storage and bounded retention', () => {
  const cfg = loadServerConfig({
    GHOST_SOURCE_SNAPSHOT_DATABASE_URL: 'postgresql://ghost:secret@db.example.test:5432/ghost',
    GHOST_SOURCE_SNAPSHOT_RETENTION_DAYS: '90',
  });
  assert.equal(cfg.sourceSnapshotDatabaseUrl, 'postgresql://ghost:secret@db.example.test:5432/ghost');
  assert.equal(cfg.sourceSnapshotRetentionDays, 90);
  assert.throws(() => loadServerConfig({
    GHOST_SOURCE_SNAPSHOT_DATABASE_URL: 'https://db.example.test/ghost',
  }), ConfigurationError);
  assert.equal(loadServerConfig({ GHOST_SOURCE_SNAPSHOT_RETENTION_DAYS: '0' }).sourceSnapshotRetentionDays, 30);
  assert.equal(loadServerConfig({ GHOST_SOURCE_SNAPSHOT_RETENTION_DAYS: '3651' }).sourceSnapshotRetentionDays, 30);
});


test('semantic evidence verification is disabled unless explicitly enabled', () => {
  assert.equal(loadServerConfig({}).semanticEvidenceEnabled, false);
  assert.equal(loadServerConfig({ GHOST_SEMANTIC_EVIDENCE_ENABLED: 'true' }).semanticEvidenceEnabled, true);
  assert.equal(loadServerConfig({ GHOST_SEMANTIC_EVIDENCE_ENABLED: 'yes' }).semanticEvidenceEnabled, false);
});

test('Brave web search key is optional and placeholder values are ignored', () => {
  assert.equal(loadServerConfig({}).braveSearchApiKey, undefined);
  assert.equal(loadServerConfig({ BRAVE_SEARCH_API_KEY: 'YOUR_BRAVE_SEARCH_API_KEY' }).braveSearchApiKey, undefined);
  assert.equal(loadServerConfig({ BRAVE_SEARCH_API_KEY: 'brave-test-key' }).braveSearchApiKey, 'brave-test-key');
});


test('Flowda extraction key is optional and placeholder values are ignored', () => {
  assert.equal(loadServerConfig({}).flowdaApiKey, undefined);
  assert.equal(loadServerConfig({ FLOWDA_API_KEY: 'YOUR_FLOWDA_API_KEY' }).flowdaApiKey, undefined);
  assert.equal(loadServerConfig({ FLOWDA_API_KEY: 'flowda-test-key' }).flowdaApiKey, 'flowda-test-key');
});


test('OpenAlex API key is optional and placeholder values are ignored', () => {
  assert.equal(loadServerConfig({}).openAlexApiKey, undefined);
  assert.equal(loadServerConfig({ OPENALEX_API_KEY: 'YOUR_OPENALEX_API_KEY' }).openAlexApiKey, undefined);
  assert.equal(loadServerConfig({ OPENALEX_API_KEY: 'openalex-free-test-key' }).openAlexApiKey, 'openalex-free-test-key');
});

test('core Neon Auth is disabled by default and requires a complete HTTPS configuration when enabled', () => {
  const disabled = loadServerConfig({});
  assert.equal(disabled.neonAuthRequired, false);
  assert.equal(disabled.neonAuthIssuer, undefined);
  assert.equal(disabled.neonAuthJwksUrl, undefined);

  assert.throws(() => loadServerConfig({ GHOST_AUTH_REQUIRED: 'true' }), ConfigurationError);
  assert.throws(() => loadServerConfig({
    GHOST_AUTH_ISSUER: 'https://auth.example.test',
  }), ConfigurationError);
  assert.throws(() => loadServerConfig({
    GHOST_AUTH_REQUIRED: 'true',
    GHOST_AUTH_ISSUER: 'http://auth.example.test',
    GHOST_AUTH_JWKS_URL: 'https://auth.example.test/jwks',
  }), ConfigurationError);

  const enabled = loadServerConfig({
    GHOST_AUTH_REQUIRED: 'true',
    GHOST_AUTH_ISSUER: 'https://auth.example.test/',
    GHOST_AUTH_JWKS_URL: 'https://auth.example.test/auth/.well-known/jwks.json',
  });
  assert.equal(enabled.neonAuthRequired, true);
  assert.equal(enabled.neonAuthIssuer, 'https://auth.example.test');
  assert.equal(enabled.neonAuthJwksUrl, 'https://auth.example.test/auth/.well-known/jwks.json');
});
