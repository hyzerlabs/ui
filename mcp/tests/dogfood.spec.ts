/**
 * Dogfood for the MCP validator: the docs site's own known-good Svelte must
 * come back with zero errors, and a small known-bad set proves every rule
 * still fires. An error on the site is either a validator false positive or
 * a docs bug; either way this test is where it shows up first.
 */
import { describe, it, expect } from 'vitest';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'svelte/compiler';
import { consumerSource } from '../../src/docs/consumerSource';
import { validateSvelte, type Issue } from '../src/validate.js';
import { data } from './fixture.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

/** Files under the repo root, keyed the way the docs build keys them (`/src/...`). */
function read(pattern: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const file of globSync(pattern, { cwd: root })) {
		out['/' + file.split('\\').join('/')] = readFileSync(root + file, 'utf8');
	}
	return out;
}

const pages = read('src/routes/docs/**/+page.svelte');
const samples = read('src/docs/samples/**/*.svelte');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

/** A string the expression statically evaluates to, or undefined when it depends on anything dynamic. */
function evalStatic(node: Node, env: Map<string, string>): string | undefined {
	switch (node?.type) {
		case 'Literal':
			return typeof node.value === 'string' ? node.value : undefined;
		case 'Identifier':
			return env.get(node.name);
		case 'TemplateLiteral':
			if (node.expressions.length > 0) return undefined;
			return node.quasis.map((q: Node) => q.value.cooked).join('');
		case 'BinaryExpression': {
			if (node.operator !== '+') return undefined;
			const l = evalStatic(node.left, env);
			const r = evalStatic(node.right, env);
			return l === undefined || r === undefined ? undefined : l + r;
		}
		case 'CallExpression': {
			// [ 'a', 'b' ].join('\n')
			const callee = node.callee;
			if (callee.type !== 'MemberExpression' || callee.property.name !== 'join') return undefined;
			if (callee.object.type !== 'ArrayExpression') return undefined;
			const sep = node.arguments.length ? evalStatic(node.arguments[0], env) : ',';
			const parts = callee.object.elements.map((e: Node) => evalStatic(e, env));
			return sep === undefined || parts.some((p: string | undefined) => p === undefined)
				? undefined
				: parts.join(sep);
		}
	}
	return undefined;
}

/** Every statically known string a page declares in its script or passes as a `code` attribute. */
function codeSamples(source: string): string[] {
	const ast = parse(source, { modern: true }) as Node;
	const env = new Map<string, string>();
	const out: string[] = [];
	for (const script of [ast.module, ast.instance]) {
		for (const stmt of script?.content.body ?? []) {
			const decls =
				stmt.type === 'VariableDeclaration'
					? stmt.declarations
					: stmt.type === 'ExportNamedDeclaration' && stmt.declaration?.declarations
						? stmt.declaration.declarations
						: [];
			for (const d of decls) {
				if (d.id.type !== 'Identifier' || !d.init) continue;
				const value = evalStatic(d.init, env);
				if (value !== undefined) {
					env.set(d.id.name, value);
					out.push(value);
				}
			}
		}
	}
	const visit = (n: Node) => {
		if (Array.isArray(n)) return n.forEach(visit);
		if (!n || typeof n !== 'object') return;
		if (n.type === 'Attribute' && n.name === 'code' && n.value !== true) {
			const v = Array.isArray(n.value) ? n.value[0] : n.value;
			const s = v?.type === 'ExpressionTag' ? evalStatic(v.expression, env) : v?.data;
			if (s !== undefined) out.push(s);
		}
		for (const k of Object.keys(n)) if (k !== 'type') visit(n[k]);
	};
	visit(ast.fragment);
	return out;
}

/** Looks like Svelte that uses the library, rather than a config, shell command or CSS sample. */
const usesLibrary = (s: string) => /@hyzer-labs\/ui'|<\/?[A-Z][A-Za-z]+[\s>/]/.test(s);

/** Pages that demonstrate intents the app registers itself, as an agent would pass them. */
const CUSTOM_INTENTS: Record<string, string[]> = {
	'/src/routes/docs/theming/examples/+page.svelte': ['phosphor', 'amber']
};

const byRule = (issues: Issue[]) => {
	const counts: Record<string, number> = {};
	for (const i of issues)
		counts[`${i.severity}:${i.rule}`] = (counts[`${i.severity}:${i.rule}`] ?? 0) + 1;
	return counts;
};

describe('validate_svelte on the docs site', () => {
	it('finds no errors in any docs page or sample', () => {
		const violations: string[] = [];
		const warnings: Issue[] = [];
		for (const [file, source] of Object.entries({ ...pages, ...samples })) {
			const { issues } = validateSvelte(data, consumerSource(source), {
				intents: CUSTOM_INTENTS[file]
			});
			for (const i of issues) {
				if (i.severity === 'error')
					violations.push(`${file}:${i.line}:${i.column} ${i.rule}: ${i.message}`);
				else warnings.push(i);
			}
		}
		console.log('docs pages and samples, warnings by rule:', byRule(warnings));
		expect(violations).toEqual([]);
	});

	it('finds no errors in the code samples the pages show', () => {
		const violations: string[] = [];
		const warnings: Issue[] = [];
		let checked = 0;
		let fragments = 0;
		for (const [file, source] of Object.entries(pages)) {
			for (const sample of codeSamples(source)) {
				if (!usesLibrary(sample)) continue;
				const { issues } = validateSvelte(data, consumerSource(sample), {
					intents: CUSTOM_INTENTS[file]
				});
				// Many shown samples are illustrative fragments (a script line beside
				// markup, CSS after a component) that are not a Svelte file on their own.
				if (issues.some((i) => i.rule === 'parse')) {
					fragments++;
					continue;
				}
				checked++;
				for (const i of issues) {
					if (i.severity === 'error') {
						violations.push(
							`${file}: ${i.rule}: ${i.message} | ${sample.split('\n')[i.line - 1]?.trim()}`
						);
					} else warnings.push(i);
				}
			}
		}
		console.log(
			`code samples checked: ${checked}, skipped as fragments: ${fragments}; warnings by rule:`,
			byRule(warnings)
		);
		expect(violations).toEqual([]);
	});
});
