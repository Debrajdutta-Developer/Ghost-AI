import type { PluginManifest } from './plugin-manifest.ts';

export interface PluginScaffold {
  schemaVersion: 1;
  files: Record<string,string>;
}
function zodType(type: string, property: Record<string,unknown>, optional: boolean): string {
  let expression = type === 'string' ? 'z.string()' :
    type === 'number' ? 'z.number()' :
    type === 'integer' ? 'z.number().int()' : 'z.boolean()';
  if (type === 'string' && typeof property.description === 'string') expression += '.describe(' + JSON.stringify(property.description) + ')';
  return optional ? expression + '.optional()' : expression;
}
export function buildPluginScaffold(manifest: PluginManifest): PluginScaffold {
  const tools = manifest.tools.map((tool) => {
    const properties = (tool.inputSchema.properties ?? {}) as Record<string,Record<string,unknown>>;
    const required = new Set((tool.inputSchema.required ?? []) as string[]);
    const shape = Object.entries(properties).map(([key,value]) => '  ' + key + ': ' + zodType(String(value.type),value,!required.has(key))).join(',\\n');
    return 'server.registerTool(' + JSON.stringify(tool.name) + ', {\\n' +
      '  description: ' + JSON.stringify(tool.description) + ',\\n' +
      '  inputSchema: { ' + shape + ' },\\n' +
      '}, async (_input) => ({\\n' +
      '  content: [{ type: "text", text: ' + JSON.stringify('TODO: implement ' + tool.name + ' with explicit authorization, validation, timeouts, and audit logging.') + ' }],\\n' +
      '  isError: true,\\n' +
      '}));';
  }).join('\\n\\n');
  const source = [
    "import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';",
    "import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';",
    "import { z } from 'zod';",
    '',
    'const server = new McpServer({ name: ' + JSON.stringify(manifest.name) + ', version: ' + JSON.stringify(manifest.version) + ' });',
    '',
    tools,
    '',
    'const transport = new StdioServerTransport();',
    'await server.connect(transport);',
  ].join('\\n');
  return {
    schemaVersion: 1,
    files: {
      'package.json': JSON.stringify({
        name: manifest.name, version: manifest.version, private: true, type: 'module',
        scripts: { build: 'tsc -p tsconfig.json', start: 'node dist/index.js', test: 'node --test' },
        dependencies: { '@modelcontextprotocol/sdk': '^1.25.2', zod: '^4.0.0' },
        devDependencies: { '@types/node': '^22.0.0', typescript: '^5.8.0' },
      },null,2) + '\\n',
      'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, outDir: 'dist', rootDir: 'src', skipLibCheck: true }, include: ['src/**/*.ts'] },null,2) + '\\n',
      'src/index.ts': source,
      'plugin.manifest.json': JSON.stringify(manifest,null,2) + '\\n',
      'README.md': [
        '# ' + manifest.name, '', manifest.description, '',
        '## Safety status', '',
        '- This is a generated starter project, not an installed or trusted plugin.',
        '- Every tool handler intentionally returns a TODO error until implemented and reviewed.',
        '- Do not add credentials to source files or commit secrets.',
        '- Add explicit per-tool authorization, input validation, outbound-host allowlists, timeouts, quotas, and audit logs before deployment.',
        '- Review all dependencies, licenses, generated code, and security behavior before use.',
        '',
        '## Build', '',
        'Install dependencies, then run npm run build.', '',
        '## Tools', '',
        ...manifest.tools.map((tool) => '- ' + tool.name + ' — ' + tool.description),
      ].join('\\n') + '\\n',
    },
  };
}
