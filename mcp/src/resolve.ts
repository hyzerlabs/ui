import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { DataSource, McpData } from './data.js';

/** The installed @hyzer-labs/ui version for a project, or undefined when it isn't installed. */
function installedVersion(require: NodeJS.Require): string | undefined {
	for (const dir of require.resolve.paths('@hyzer-labs/ui') ?? []) {
		const pkg = join(dir, '@hyzer-labs/ui/package.json');
		if (existsSync(pkg)) {
			return (JSON.parse(readFileSync(pkg, 'utf8')) as { version?: string }).version;
		}
	}
	return undefined;
}

/**
 * Local data resolution: the project's own installed package first (so the
 * answer matches the version the project runs), then the snapshot bundled
 * with this server. `createRequire` from the project's package.json follows
 * the project's own node_modules layout, strict pnpm included.
 */
export function resolveData(cwd: string, bundledPath: string): DataSource {
	const require = createRequire(join(cwd, 'package.json'));
	const installed = installedVersion(require);
	try {
		const file = require.resolve('@hyzer-labs/ui/mcp-data.json');
		return {
			data: JSON.parse(readFileSync(file, 'utf8')) as McpData,
			source: 'project',
			installedVersion: installed
		};
	} catch {
		// Not installed, or a release from before the data file existed.
	}
	if (!existsSync(bundledPath)) {
		throw new Error(
			`no reference data: @hyzer-labs/ui/mcp-data.json is not installed and ${bundledPath} is missing`
		);
	}
	return {
		data: JSON.parse(readFileSync(bundledPath, 'utf8')) as McpData,
		source: 'bundled',
		installedVersion: installed
	};
}
