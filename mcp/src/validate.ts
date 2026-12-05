/**
 * `validate_svelte`: parse a Svelte snippet with the compiler's parser and
 * check it against the rules in mcp-data.json. No type checking, no compile
 * step, no network. Every rule reads generated data, so a rule cannot
 * disagree with the docs.
 */
import { parse } from 'svelte/compiler';
import { distance } from './distance.js';
import type { McpData, LlmsFullJsonComponent } from './data.js';

export interface Issue {
	rule:
		| 'parse'
		| 'unknown-export'
		| 'wrong-subpath'
		| 'deep-import'
		| 'unknown-prop'
		| 'invalid-value'
		| 'missing-required'
		| 'palette-token';
	severity: 'error' | 'warning';
	message: string;
	line: number;
	column: number;
	suggestion?: string;
}

export interface ValidateResult {
	ok: boolean;
	issues: Issue[];
}

const PKG = '@hyzer-labs/ui';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

function closest(name: string, candidates: string[], max: number): string[] {
	return candidates
		.map((c) => [c, distance(name.toLowerCase(), c.toLowerCase())] as const)
		.filter(([, d]) => d <= max)
		.sort((a, b) => a[1] - b[1])
		.map(([c]) => c);
}

/** Every node object in a tree, depth first. */
function* walk(node: Node): Generator<Node> {
	if (Array.isArray(node)) {
		for (const child of node) yield* walk(child);
	} else if (node && typeof node === 'object') {
		if (typeof node.type === 'string') yield node;
		for (const key of Object.keys(node)) {
			if (key !== 'type') yield* walk(node[key]);
		}
	}
}

/** A string-literal union (`'sm' | 'md'`), or one that also names `Intent`. */
function parseUnion(type: string): { literals: string[]; intent: boolean } | null {
	const parts = type.split('|').map((p) => p.trim());
	const literals: string[] = [];
	let intent = false;
	for (const part of parts) {
		const m = /^(['"])(.*)\1$/.exec(part);
		// A literal like '<side>-start' is shorthand for a family of values, not one value.
		if (m && /[<>]/.test(m[2])) return null;
		if (m) literals.push(m[2]);
		else if (part === 'Intent') intent = true;
		else return null;
	}
	return literals.length || intent ? { literals, intent } : null;
}

/** Prop names a row documents (`src / alt` documents two). */
const rowNames = (name: string) => name.split('/').map((n) => n.trim());

/**
 * The parser only reads CSS (and PostCSS) in a `<style>` block, so a block in
 * another language (`lang="scss"`, `less`, `stylus`) would fail the parse on
 * valid code. Replace such a block's content with whitespace of the same
 * length, newlines kept, so every position stays where it was.
 */
function blankForeignStyles(code: string): string {
	return code.replace(
		/(<style\b[^>]*\blang\s*=\s*["']?(?!(?:css|postcss)["'\s>/])[\w-]+["']?[^>]*>)([\s\S]*?)(<\/style>)/gi,
		(_, open: string, body: string, close: string) => open + body.replace(/[^\n]/g, ' ') + close
	);
}

export function validateSvelte(
	data: McpData,
	code: string,
	options: { intents?: string[] } = {}
): ValidateResult {
	const lineStarts = [0];
	for (let i = 0; i < code.length; i++) if (code[i] === '\n') lineStarts.push(i + 1);
	const pos = (offset: number) => {
		let lo = 0;
		let hi = lineStarts.length - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (lineStarts[mid] <= offset) lo = mid;
			else hi = mid - 1;
		}
		return { line: lo + 1, column: offset - lineStarts[lo] + 1 };
	};
	const issues: Issue[] = [];
	const add = (
		rule: Issue['rule'],
		severity: Issue['severity'],
		offset: number,
		message: string,
		suggestion?: string
	) =>
		issues.push({ rule, severity, message, ...pos(offset), ...(suggestion ? { suggestion } : {}) });

	let ast: Node;
	try {
		ast = parse(blankForeignStyles(code), { modern: true });
	} catch (e) {
		const err = e as { message?: string; start?: { line: number; column: number } };
		return {
			ok: false,
			issues: [
				{
					rule: 'parse',
					severity: 'error',
					message: err.message ?? 'Could not parse the Svelte source.',
					line: err.start?.line ?? 1,
					column: (err.start?.column ?? 0) + 1
				}
			]
		};
	}

	const componentsByName = new Map<string, LlmsFullJsonComponent>(
		data.components.map((c) => [c.name, c])
	);
	const hasScript = Boolean(ast.instance || ast.module);
	/** Local tag name to library component name. */
	const libraryLocals = new Map<string, string>();

	// ----------------------------------------------------------- imports
	const exportKeys = Object.keys(data.exports);
	const importedFrom = (name: string): string | undefined =>
		exportKeys.find((k) => k !== '.' && data.exports[k].includes(name)) ??
		(data.exports['.'].includes(name) ? '.' : undefined);
	const specifierOf = (key: string) => (key === '.' ? PKG : `${PKG}/${key.slice(2)}`);

	for (const script of [ast.module, ast.instance]) {
		if (!script) continue;
		for (const stmt of script.content.body) {
			if (stmt.type !== 'ImportDeclaration') continue;
			const source = String(stmt.source.value);
			if (source !== PKG && !source.startsWith(`${PKG}/`)) continue;
			const key = source === PKG ? '.' : `./${source.slice(PKG.length + 1)}`;
			const specs = stmt.specifiers as Node[];
			if (source === PKG) {
				for (const s of specs) {
					if (s.type === 'ImportSpecifier') libraryLocals.set(s.local.name, s.imported.name);
				}
			}
			const wildcard = exportKeys.find((k) => {
				if (!k.includes('*')) return false;
				const [pre, post] = k.split('*');
				return key.startsWith(pre) && key.endsWith(post) && key.length > pre.length + post.length;
			});
			if (key in data.exports) {
				for (const s of specs) {
					if (s.type !== 'ImportSpecifier') continue;
					const name = String(s.imported.name ?? s.imported.value);
					if (data.exports[key].includes(name)) continue;
					const elsewhere = importedFrom(name);
					if (elsewhere) {
						add(
							'wrong-subpath',
							'error',
							s.start,
							`\`${name}\` is not exported from '${source}'.`,
							`import { ${name} } from '${specifierOf(elsewhere)}';`
						);
					} else {
						const near = closest(name, data.exports[key], 2)[0];
						add(
							'unknown-export',
							'error',
							s.start,
							`'${source}' has no export named \`${name}\`.${near ? ` Did you mean \`${near}\`?` : ''}`,
							near
						);
					}
				}
			} else if (!wildcard) {
				const local =
					specs.find((s) => s.type === 'ImportDefaultSpecifier')?.local.name ??
					specs.find((s) => s.type === 'ImportSpecifier')?.imported.name ??
					source
						.split('/')
						.pop()
						?.replace(/\.\w+$/, '');
				const where = local ? importedFrom(String(local)) : undefined;
				add(
					'deep-import',
					'error',
					stmt.start,
					`'${source}' is not a public entry point. Import from a documented subpath instead.`,
					where ? `import { ${local} } from '${specifierOf(where)}';` : undefined
				);
			}
		}
	}

	// -------------------------------------------------------- components
	const intents = new Set([...data.intents, ...(options.intents ?? [])]);

	for (const node of walk(ast.fragment)) {
		if (node.type !== 'Component') continue;
		const name: string | undefined = hasScript
			? libraryLocals.get(node.name)
			: // Tooltip is an attachment (`tooltip`), not a tag, so it has no root export of that name.
				componentsByName.has(node.name) && data.exports['.'].includes(node.name)
				? node.name
				: undefined;
		const doc = name ? componentsByName.get(name) : undefined;
		if (!doc) continue;

		const documented = new Set(doc.props.flatMap((p) => rowNames(p.name)));
		const rest = Boolean(doc.restNote);
		const provided = new Set<string>();
		let spread = false;

		for (const attr of node.attributes as Node[]) {
			if (attr.type === 'SpreadAttribute') {
				spread = true;
				continue;
			}
			if (attr.type === 'BindDirective') {
				provided.add(attr.name);
				continue;
			}
			if (attr.type !== 'Attribute') continue;
			provided.add(attr.name);
			const isStatic =
				Array.isArray(attr.value) && attr.value.every((v: Node) => v.type === 'Text');
			const dynamic = attr.value !== true && !isStatic;

			if (
				!documented.has(attr.name) &&
				!dynamic &&
				attr.name !== 'class' &&
				!attr.name.startsWith('aria-') &&
				!attr.name.startsWith('data-') &&
				!attr.name.startsWith('on') &&
				// CSS custom property attributes (`--hz-stack-gap="1rem"`) are styling, not props.
				!attr.name.startsWith('--')
			) {
				const near = closest(attr.name, [...documented], 3).slice(0, 3);
				const hint = near.length ? ` Closest documented props: ${near.join(', ')}.` : '';
				if (!rest) {
					add(
						'unknown-prop',
						'error',
						attr.start,
						`<${node.name}> has no prop \`${attr.name}\`.${hint}`,
						near[0]
					);
				} else if (/[A-Z]/.test(attr.name)) {
					add(
						'unknown-prop',
						'warning',
						attr.start,
						`\`${attr.name}\` is not a documented prop of <${node.name}>. It passes through to the root element as an HTML attribute.${hint}`,
						near[0]
					);
				}
			}

			if (isStatic && documented.has(attr.name)) {
				const row = doc.props.find((p) => rowNames(p.name).includes(attr.name));
				const union = row && parseUnion(row.type);
				if (union) {
					const value = attr.value.map((v: Node) => v.data).join('');
					const allowed = [...union.literals, ...(union.intent ? [...intents] : [])];
					if (!allowed.includes(value)) {
						add(
							'invalid-value',
							'error',
							attr.start,
							`\`${value}\` is not a valid ${attr.name} for <${node.name}>. Allowed: ${allowed.join(', ')}.` +
								(union.intent
									? ' To allow a custom intent, pass it in the `intents` argument of validate_svelte.'
									: ''),
							closest(value, allowed, 2)[0]
						);
					}
				}
			}
		}

		const hasContent = (node.fragment?.nodes ?? []).some(
			(n: Node) => !(n.type === 'Text' && !n.data.trim()) && n.type !== 'SnippetBlock'
		);
		for (const n of node.fragment?.nodes ?? []) {
			if (n.type === 'SnippetBlock') provided.add(n.expression.name);
		}
		if (hasContent) provided.add('children');

		if (!spread) {
			for (const row of doc.props) {
				const names = rowNames(row.name);
				if (row.required && names.every((n) => !provided.has(n))) {
					add(
						'missing-required',
						'error',
						node.start,
						`<${node.name}> is missing required prop \`${row.name}\` (${row.type}).`
					);
				}
			}
		}
	}

	// ----------------------------------------------------- palette tokens
	const palette = (from: number, to: number) => {
		const at = code.slice(from, to).indexOf('--hz-palette-');
		if (at >= 0) {
			add(
				'palette-token',
				'warning',
				from + at,
				'`--hz-palette-*` is the raw hue layer. Use `--hz-color-*` for roles (surface, text, border) or `--hz-intent-*` for meaning, so theme overrides apply.',
				'--hz-color-*'
			);
		}
	};
	if (ast.css) palette(ast.css.start, ast.css.end);
	for (const node of walk(ast.fragment)) {
		if (node.type === 'Attribute' && node.name === 'style') palette(node.start, node.end);
		if (node.type === 'StyleDirective') palette(node.start, node.end);
	}

	issues.sort((a, b) => a.line - b.line || a.column - b.column);
	return { ok: !issues.some((i) => i.severity === 'error'), issues };
}
