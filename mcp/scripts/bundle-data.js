// Copy the UI package's latest mcp-data.json next to the built bin: the
// snapshot the server falls back to when a project's installed
// @hyzer-labs/ui predates the data file. Generate it first with
// `pnpm run gen:mcp-data` in the repo root.
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const from = join(here, '../../dist/mcp-data.json');
if (!existsSync(from)) {
	console.error(
		`bundle-data: ${from} not found. Run "pnpm run gen:mcp-data" in the repo root first.`
	);
	process.exit(1);
}
copyFileSync(from, join(here, '../dist/mcp-data.json'));
console.log('bundle-data: dist/mcp-data.json');
