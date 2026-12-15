export type PluginCategory = 'image' | 'scheduler' | 'storage' | 'developer' | 'research' | 'integration';

export interface PluginCatalogEntry {
  id: string;
  name: string;
  description: string;
  category: PluginCategory;
  sourceUrl: string;
  license: string;
  integration: 'existing-provider' | 'adapter-candidate' | 'runtime-foundation';
  status: 'available-in-core' | 'reviewed-candidate' | 'requires-operator-setup';
  notes: string;
}

/** Catalog presence never means a package is installed or executable. */
export const PLUGIN_CATALOG: readonly PluginCatalogEntry[] = [
  { id: 'mcp-typescript-sdk', name: 'MCP TypeScript SDK', description: 'Protocol foundation for building and connecting tool-based plugins.', category: 'developer', sourceUrl: 'https://github.com/modelcontextprotocol/typescript-sdk', license: 'Apache-2.0 / MIT (check individual files)', integration: 'runtime-foundation', status: 'reviewed-candidate', notes: 'Official SDK for validated tools, resources, and prompts; not itself a user-facing plugin.' },
  { id: 'google-artemis', name: 'Google ARTEMIS', description: 'Natural-language Android automation and mobile app testing exposed through a local MCP server.', category: 'integration', sourceUrl: 'https://github.com/google/artemis', license: 'Apache-2.0 (review third-party components separately)', integration: 'adapter-candidate', status: 'requires-operator-setup', notes: 'Local device-side runtime, not a cloud model. Requires an authorized Android device or emulator and ADB. GHOST AI needs a separately authenticated, owner-approved bridge before it can invoke ARTEMIS; listing this candidate does not install or execute it.' },
  { id: 'comfyui', name: 'ComfyUI', description: 'Node-based image-generation engine with an HTTP API and reusable workflows.', category: 'image', sourceUrl: 'https://github.com/Comfy-Org/ComfyUI', license: 'GPL-3.0', integration: 'adapter-candidate', status: 'requires-operator-setup', notes: 'Connect through a server-side adapter to an operator-managed endpoint. Review GPL obligations and model-specific licenses separately.' },
  { id: 'graphile-worker', name: 'Graphile Worker', description: 'PostgreSQL-backed background jobs, retries, and recurring schedules.', category: 'scheduler', sourceUrl: 'https://github.com/graphile/worker', license: 'MIT', integration: 'adapter-candidate', status: 'requires-operator-setup', notes: 'Strong fit for Neon/Postgres. Requires a continuously running worker; a sleeping web instance is not reliable scheduling infrastructure.' },
  { id: 'seaweedfs', name: 'SeaweedFS', description: 'S3-compatible object storage for files and generated media.', category: 'storage', sourceUrl: 'https://github.com/seaweedfs/seaweedfs', license: 'Apache-2.0', integration: 'adapter-candidate', status: 'requires-operator-setup', notes: 'Infrastructure option, not code to run inside the web process. Use behind a storage adapter when an S3 endpoint is available.' },
  { id: 'openalex', name: 'OpenAlex', description: 'Scholarly works, authors, institutions, and topic discovery.', category: 'research', sourceUrl: 'https://openalex.org/', license: 'Public API; provider terms and rate limits apply', integration: 'existing-provider', status: 'available-in-core', notes: 'Already used by GHOST AI research discovery; can later be exposed as a permission-scoped plugin tool.' },
  { id: 'crossref', name: 'Crossref', description: 'DOI metadata and scholarly publication lookup.', category: 'research', sourceUrl: 'https://www.crossref.org/documentation/retrieve-metadata/rest-api/', license: 'Public API; provider terms and rate limits apply', integration: 'existing-provider', status: 'available-in-core', notes: 'Already used by GHOST AI research discovery; not a separately installed executable plugin.' },
  { id: 'github', name: 'GitHub', description: 'Repository, source-code, issue, and pull-request workflows.', category: 'integration', sourceUrl: 'https://github.com/modelcontextprotocol/servers', license: 'Varies by server/package; verify before installation', integration: 'existing-provider', status: 'available-in-core', notes: 'GHOST AI already has GitHub-backed cloud-mesh provider functionality. Reuse scoped OAuth grants, never raw user tokens.' },
  { id: 'google-drive', name: 'Google Drive', description: 'Search and read user-authorized Drive files.', category: 'integration', sourceUrl: 'https://github.com/modelcontextprotocol/servers', license: 'Varies by server/package; verify before installation', integration: 'existing-provider', status: 'available-in-core', notes: 'A Google Drive provider exists in cloud-mesh. Check exact capabilities before claiming upload/write support.' },
] as const;

export function getPluginCatalogEntry(id: string): PluginCatalogEntry | undefined {
  return PLUGIN_CATALOG.find((entry) => entry.id === id);
}
