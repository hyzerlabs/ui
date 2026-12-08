#!/usr/bin/env node
/** The `hyzer-mcp` bin: the local server over stdio. Diagnostics go to stderr only. */
import { fileURLToPath } from 'node:url';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { resolveData } from './resolve.js';
import { createServer } from './server.js';
import { validateSvelte } from './validate.js';

try {
	const src = resolveData(
		process.cwd(),
		fileURLToPath(new URL('./mcp-data.json', import.meta.url))
	);
	console.error(`hyzer-mcp: @hyzer-labs/ui ${src.data.version} reference (${src.source})`);
	serveStdio(() => createServer(src, { validate: validateSvelte }), {
		onerror: (e) => console.error(`hyzer-mcp: ${e.message}`)
	});
} catch (e) {
	console.error(`hyzer-mcp: ${(e as Error).message}`);
	process.exit(1);
}
