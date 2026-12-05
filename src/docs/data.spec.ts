/**
 * Holds src/docs/data/ against the manifest and the library source — specs/40
 * R1/R2. Mirrors hooks.spec.ts's registry-keyed-by-component pattern: two
 * tests pin coverage in both directions (every component page has an entry;
 * every entry has a page), and a third holds the documented prop names
 * against the component source that actually declares them.
 *
 * The prop check is `documented ⊆ source`, not the reverse — it catches a
 * renamed or removed prop left stale in the docs, which is what R2 asks for.
 * The opposite direction (every real prop documented, types/defaults/
 * required flags correct) is a manual, per-page checklist item; a lint rule
 * can't read intent well enough to fill it in.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { componentDocs } from './data/index.js';
import { isSection, manifest, sectionPages } from './manifest';

const COMPONENTS = join(process.cwd(), 'src/lib/components');
const LIB = join(process.cwd(), 'src/lib');

/** Component pages, from the manifest's Components section — same helper as hooks.spec.ts. */
const componentPages = (() => {
	const section = manifest.find((e) => isSection(e) && e.label === 'Components');
	if (!section || !isSection(section)) throw new Error('No Components section in the manifest');
	return sectionPages(section);
})();

/**
 * <Name> → its .svelte source. The mapping from a registry entry to its
 * component source is this convention (specs/40 R2): the registry key IS
 * the manifest label IS the file stem — the same convention hooks.spec.ts's
 * componentSource() already relies on, holding here so a registry key with
 * no matching file fails loudly rather than silently reading nothing.
 */
function componentSource(name: string): string {
	// Tooltip (specs/50) has no Tooltip.svelte — `tooltip` is an attachment,
	// not a component; its documented options live in attachments/tooltip.ts.
	if (name === 'Tooltip') {
		return readFileSync(join(LIB, 'attachments/tooltip.ts'), 'utf8');
	}
	// Icons (specs/53 IA move) have no Icons.svelte either — every glyph is
	// generated from one template, which is where the props are declared.
	if (name === 'Icons') {
		return readFileSync(join(LIB, '../../scripts/gen-icons.ts'), 'utf8');
	}
	return readFileSync(join(COMPONENTS, `${name}.svelte`), 'utf8');
}

function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

describe('data/ — coverage (specs 40 R1)', () => {
	it('every component page has a registry entry', () => {
		const missing = componentPages.filter((p) => !componentDocs[p.label]);
		expect(missing.map((p) => p.label)).toEqual([]);
	});

	it('has no entry for a component that has no page', () => {
		const labels = new Set(componentPages.map((p) => p.label));
		const orphans = Object.keys(componentDocs).filter((k) => !labels.has(k));
		expect(orphans).toEqual([]);
	});

	// Descriptions moved to the manifest (specs/53 R8) — one source for the
	// sidebar, the page's own lead line and llms.txt. manifest.spec.ts owns
	// the "every page has one" guard now.
	it('every entry has an importLine', () => {
		const violations: string[] = [];
		for (const [name, doc] of Object.entries(componentDocs)) {
			if (!doc.importLine.length) violations.push(`${name}: empty importLine`);
		}
		expect(violations).toEqual([]);
	});
});

describe('data/ — documented props exist in source (specs 40 R2)', () => {
	it('every documented prop name appears in its component source', () => {
		const violations: string[] = [];
		for (const [name, doc] of Object.entries(componentDocs)) {
			const src = componentSource(name);
			for (const row of doc.props ?? []) {
				// A row may document several sibling props at once (Lightbox's
				// single-image sugar: 'src / alt / thumbSrc / caption' — one type,
				// default, and note shared by four real props) — check each name.
				for (const propName of row.name.split('/').map((n) => n.trim())) {
					const re = new RegExp('\\b' + escapeRegExp(propName) + '\\b');
					if (!re.test(src)) {
						violations.push(`${name}: documented prop \`${propName}\` not found in ${name}.svelte`);
					}
				}
			}
		}
		expect(violations).toEqual([]);
	});
});

describe('data/ — rows are well-formed', () => {
	it('every prop row has a name, type, and default', () => {
		const violations: string[] = [];
		for (const [name, doc] of Object.entries(componentDocs)) {
			for (const row of doc.props ?? []) {
				if (!row.name.length) violations.push(`${name}: a prop row has no name`);
				if (!row.type.length) violations.push(`${name}/${row.name}: no type`);
				if (!row.default.length) violations.push(`${name}/${row.name}: no default`);
			}
			for (const t of doc.types ?? []) {
				if (!t.name.length) violations.push(`${name}: a types entry has no name`);
				if (!t.props.length) violations.push(`${name}/${t.name}: no props`);
			}
			for (const link of doc.a11yLinks ?? []) {
				if (!link.label.length) violations.push(`${name}: an a11yLink has no label`);
				if (!link.href.length) violations.push(`${name}/${link.label}: no href`);
			}
		}
		expect(violations).toEqual([]);
	});
});

/**
 * The names of every prop a component's `$props` type declares without `?`,
 * read with the TypeScript checker from the script block of each .svelte
 * file (the `Props` annotation on the `$props()` destructure, with `extends`
 * and `$lib/types` resolved).
 */
function requiredPropsBySource(names: string[]): Map<string, Set<string>> {
	const files = new Map<string, string>();
	const annotations = new Map<string, string>();
	for (const name of names) {
		const src = componentSource(name);
		const script = /<script[^>]*>([\s\S]*?)<\/script>/.exec(src)?.[1] ?? '';
		const annotation = /\}:\s*(\w+)\s*=\s*\$props\(\)/.exec(script)?.[1];
		if (!annotation) {
			throw new Error(`${name}: could not read the $props() type annotation from ${name}.svelte`);
		}
		const virtual = join(LIB, `__required_${name}.ts`);
		// Surface the annotated type as an export the checker can look up by name.
		files.set(virtual, `${script}\nexport type __Props = ${annotation};`);
		annotations.set(name, virtual);
	}
	const options: ts.CompilerOptions = {
		baseUrl: process.cwd(),
		paths: { '$lib/*': ['src/lib/*'] },
		moduleResolution: ts.ModuleResolutionKind.Bundler,
		module: ts.ModuleKind.ESNext,
		target: ts.ScriptTarget.ES2022,
		skipLibCheck: true,
		noEmit: true,
		strict: true,
		types: []
	};
	const host = ts.createCompilerHost(options);
	const { fileExists, readFile, getSourceFile } = host;
	host.fileExists = (f) => files.has(f) || fileExists(f);
	host.readFile = (f) => files.get(f) ?? readFile(f);
	host.getSourceFile = (f, lang, ...rest) =>
		files.has(f) ? ts.createSourceFile(f, files.get(f)!, lang) : getSourceFile(f, lang, ...rest);
	const program = ts.createProgram([...files.keys()], options, host);
	const checker = program.getTypeChecker();
	const out = new Map<string, Set<string>>();
	for (const [name, virtual] of annotations) {
		const sf = program.getSourceFile(virtual)!;
		const alias = sf.statements.find(
			(s): s is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(s) && s.name.text === '__Props'
		)!;
		const type = checker.getTypeAtLocation(alias.name);
		const required = new Set<string>();
		for (const prop of type.getProperties()) {
			if (!(prop.flags & ts.SymbolFlags.Optional)) required.add(prop.name);
		}
		out.set(name, required);
	}
	return out;
}

describe('data/ — required flags match the props type (specs/73 R1b)', () => {
	// Tooltip is an attachment and Icons are generated: neither has a $props type.
	const names = Object.keys(componentDocs).filter((n) => n !== 'Tooltip' && n !== 'Icons');
	const required = requiredPropsBySource(names);

	it('a prop row sets `required` exactly when its props type has no `?`', () => {
		const violations: string[] = [];
		for (const name of names) {
			const expected = required.get(name)!;
			for (const row of componentDocs[name].props ?? []) {
				const parts = row.name.split('/').map((n) => n.trim());
				const isRequired = parts.every((p) => expected.has(p));
				if (isRequired && !row.required) violations.push(`${name}/${row.name}: should be required`);
				if (!isRequired && row.required) violations.push(`${name}/${row.name}: is not required`);
			}
		}
		expect(violations).toEqual([]);
	});
});
