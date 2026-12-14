export interface PluginToolManifest {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface PluginManifest {
  manifestVersion: 1;
  name: string;
  description: string;
  version: string;
  runtime: 'mcp';
  tools: PluginToolManifest[];
}

export type ManifestValidation =
  | { ok: true; manifest: PluginManifest }
  | { ok: false; error: string };

const NAME = /^[a-z][a-z0-9-]{2,48}$/;
const VERSION = /^\\d+\\.\\d+\\.\\d+(?:-[a-z0-9.-]+)?$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validateInputSchema(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value) || value.type !== 'object') return false;
  if (value.additionalProperties !== false) return false;
  if (value.properties !== undefined && !isRecord(value.properties)) return false;
  const properties = isRecord(value.properties) ? Object.entries(value.properties) : [];
  if (properties.length > 20) return false;
  for (const [key, schema] of properties) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key) || !isRecord(schema)) return false;
    if (!['string', 'number', 'integer', 'boolean'].includes(String(schema.type))) return false;
    if (schema.description !== undefined && (typeof schema.description !== 'string' || schema.description.length > 240)) return false;
  }
  if (value.required !== undefined && (!Array.isArray(value.required) || value.required.length > properties.length ||
      value.required.some((item) => typeof item !== 'string' || !properties.some(([key]) => key === item)))) return false;
  return true;
}

export function validatePluginManifest(input: unknown): ManifestValidation {
  if (!isRecord(input)) return { ok: false, error: 'manifest_must_be_object' };
  if (input.manifestVersion !== 1 || input.runtime !== 'mcp') return { ok: false, error: 'unsupported_manifest_version_or_runtime' };
  if (typeof input.name !== 'string' || !NAME.test(input.name)) return { ok: false, error: 'invalid_plugin_name' };
  if (typeof input.description !== 'string' || input.description.trim().length < 10 || input.description.length > 500) return { ok: false, error: 'invalid_plugin_description' };
  if (typeof input.version !== 'string' || !VERSION.test(input.version)) return { ok: false, error: 'invalid_plugin_version' };
  if (!Array.isArray(input.tools) || input.tools.length < 1 || input.tools.length > 12) return { ok: false, error: 'invalid_plugin_tools' };

  const seen = new Set<string>();
  const tools: PluginToolManifest[] = [];
  for (const raw of input.tools) {
    if (!isRecord(raw) || typeof raw.name !== 'string' || !NAME.test(raw.name) ||
        typeof raw.description !== 'string' || raw.description.trim().length < 8 || raw.description.length > 300 ||
        !validateInputSchema(raw.inputSchema) || seen.has(raw.name)) {
      return { ok: false, error: 'invalid_plugin_tool_definition' };
    }
    seen.add(raw.name);
    tools.push({ name: raw.name, description: raw.description.trim(), inputSchema: raw.inputSchema });
  }

  return {
    ok: true,
    manifest: {
      manifestVersion: 1,
      name: input.name,
      description: input.description.trim(),
      version: input.version,
      runtime: 'mcp',
      tools,
    },
  };
}
