import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { McpData } from '../src/data.js';

const file = fileURLToPath(new URL('../../dist/mcp-data.json', import.meta.url));
if (!existsSync(file)) {
	throw new Error(
		'dist/mcp-data.json is missing: run "pnpm run gen:mcp-data" in the repo root first.'
	);
}

/** The real `buildMcpData` output, as the UI package ships it. */
export const data = JSON.parse(readFileSync(file, 'utf8')) as McpData;
