/**
 * Write `dist/mcp-data.json`, the reference data the MCP server reads from an
 * installed @hyzer-labs/ui. Run via `pnpm gen:mcp-data` (tsx) after
 * `svelte-package`; the site prerenders the same file at `/mcp-data.json`.
 */
import { globSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMcpData } from '../src/docs/mcpData.js';
import { readExportMap } from '../src/docs/exportMap.node.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

// Same keys `import.meta.glob` produces in the prerendered route.
const sources: Record<string, string> = {};
for (const file of globSync('src/routes/docs/**/+page.svelte')) {
	sources['/' + file.split('\\').join('/')] = readFileSync(file, 'utf8');
}

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const data = buildMcpData(sources, version, readExportMap(root));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/mcp-data.json', JSON.stringify(data));
console.log(`gen-mcp-data: dist/mcp-data.json (${JSON.stringify(data).length} bytes)`);
