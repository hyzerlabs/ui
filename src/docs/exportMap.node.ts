/**
 * Node-only: the public export map, read from the library source with the
 * TypeScript compiler. Type-only exports (`Intent`, `Variant`) have no
 * runtime trace, so this is the one place the whole surface is visible.
 * Kept out of mcpData.ts so that module stays pure.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

type ExportTarget = string | { types?: string };

/** Package export key to exported names. Non-module entries (CSS, JSON, globs) map to []. */
export function readExportMap(root: string): Record<string, string[]> {
	const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
		exports: Record<string, ExportTarget>;
	};
	const entries: Record<string, string> = {};
	for (const [key, target] of Object.entries(pkg.exports)) {
		const types = typeof target === 'string' ? undefined : target.types;
		if (types && !key.includes('*')) {
			entries[key] = join(
				root,
				types.replace(/^\.\/dist\//, 'src/lib/').replace(/\.d\.ts$/, '.ts')
			);
		}
	}
	const program = ts.createProgram(Object.values(entries), {
		moduleResolution: ts.ModuleResolutionKind.Bundler,
		module: ts.ModuleKind.ESNext,
		target: ts.ScriptTarget.ES2022,
		allowJs: false,
		skipLibCheck: true,
		noEmit: true,
		baseUrl: root,
		paths: { '$lib/*': ['src/lib/*'] },
		types: []
	});
	const checker = program.getTypeChecker();
	const out: Record<string, string[]> = {};
	for (const key of Object.keys(pkg.exports)) {
		const file = entries[key];
		const sf = file && program.getSourceFile(file);
		const symbol = sf && checker.getSymbolAtLocation(sf);
		out[key] = symbol
			? checker
					.getExportsOfModule(symbol)
					.map((s) => s.name)
					.sort()
			: [];
	}
	return out;
}
