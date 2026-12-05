/**
 * Holds `renderLlmsFull()` against the same data it is built from — the
 * `data.spec.ts` / `hooks.spec.ts` idiom: a `violations: string[]` array
 * asserted `toEqual([])` so every failure reports at once.
 *
 * Rendered once at module scope; every test reads the same string.
 */
import { describe, it, expect } from 'vitest';
import { buildLlmsFullJson, renderLlmsFull, renderLlmsIndex, SITE } from './llms';
import { renderAgentsMd, importSurface } from './agentRules';
import { foundationModules } from './data/foundation/index.js';
import pkg from '../../package.json';
import { componentDocs } from './data/index.js';
import { isSection, isGrouped, manifest, sectionPages, allRoutes } from './manifest';

const output = renderLlmsFull();
const lines = output.split('\n');
/** The component half: everything before the first subpath-module heading. */
const componentHalf = output.slice(0, output.indexOf('\n## @hyzer-labs/ui/'));
const componentLines = componentHalf.split('\n');

const componentsSection = (() => {
	const section = manifest.find((e) => isSection(e) && e.label === 'Components');
	if (!section || !isSection(section) || !isGrouped(section)) {
		throw new Error('No grouped Components section in the manifest');
	}
	return section;
})();

const groupLabels = componentsSection.groups.map((g) => g.label);
const pageLabels = componentsSection.groups.flatMap((g) => g.pages.map((p) => p.label));

/** The slice of the output for one component's ### section, up to the next heading. */
function sectionFor(label: string): string {
	const start = output.indexOf(`### ${label}\n`);
	expect(start, `no ### ${label} heading found`).toBeGreaterThanOrEqual(0);
	const rest = output.slice(start + 1);
	const next = rest.search(/\n#{2,3} /);
	return next === -1 ? rest : rest.slice(0, next);
}

/** A markdown table row's cells, splitting on unescaped pipes only. */
function splitRow(line: string): string[] {
	return line.split(/(?<!\\)\|/).slice(1, -1);
}

describe('renderLlmsFull — coverage (Full-R1)', () => {
	it('has one ### heading per manifest component page, in order, no duplicates, nothing extra', () => {
		const headings = componentLines.filter((l) => l.startsWith('### ')).map((l) => l.slice(4));
		expect(headings).toEqual(pageLabels);
	});
});

describe('renderLlmsFull — group headings (Full-R5)', () => {
	it('has the seven group labels as ## headings, in manifest order', () => {
		const headings = componentLines
			.filter((l) => l.startsWith('## ') && groupLabels.includes(l.slice(3)))
			.map((l) => l.slice(3));
		expect(headings).toEqual(groupLabels);
	});
});

describe('renderLlmsFull — spot checks (Full-R5)', () => {
	it("Button's section contains the variant prop row with its documented default", () => {
		const button = sectionFor('Button');
		expect(button).toContain('`variant`');
		expect(button).toContain("`'solid' \\| 'outline' \\| 'ghost' \\| 'soft'`");
		expect(button).toContain("`'solid'`");
	});

	it("Skeleton's section contains the lastLineWidth prop", () => {
		expect(sectionFor('Skeleton')).toContain('`lastLineWidth`');
	});

	it("Button's section contains its root class, data-variant attribute, and --hz-button-accent property", () => {
		const button = sectionFor('Button');
		expect(button).toContain('Root class: `hz-button`');
		expect(button).toContain('`data-variant`');
		expect(button).toContain('`--hz-button-accent`');
	});

	it('every component section contains its importLine and its absolute docs URL', () => {
		for (const group of componentsSection.groups) {
			for (const page of group.pages) {
				const doc = componentDocs[page.label];
				if (!doc) continue;
				const section = sectionFor(page.label);
				expect(section).toContain(doc.importLine);
				expect(section).toContain(`${SITE}${page.href}`);
			}
		}
	});
});

describe('renderLlmsFull — table integrity (Full-R6)', () => {
	it('every table row has the same column count as its header — the load-bearing check for escaped pipes', () => {
		const violations: string[] = [];
		for (let i = 0; i < lines.length; i++) {
			if (!/^\|(\s*---\s*\|)+$/.test(lines[i])) continue;
			const header = lines[i - 1];
			const headerCols = splitRow(header).length;
			for (let j = i + 1; j < lines.length && lines[j].startsWith('|'); j++) {
				const cols = splitRow(lines[j]).length;
				if (cols !== headerCols) {
					violations.push(`line ${j + 1} (${cols} cols, expected ${headerCols}): ${lines[j]}`);
				}
			}
		}
		expect(violations).toEqual([]);
	});

	it('no table row is blank, and a separator always has a real header directly above it', () => {
		const violations: string[] = [];
		for (let i = 0; i < lines.length; i++) {
			if (!/^\|(\s*---\s*\|)+$/.test(lines[i])) continue;
			const header = lines[i - 1];
			if (!header || !header.startsWith('|') || header.trim() === '|') {
				violations.push(`separator at line ${i + 1} has no header row above it`);
			}
		}
		expect(violations).toEqual([]);
	});
});

describe('renderLlmsFull — a component with no styling contract (Full-R7)', () => {
	it('Metatags has a Props table and no Root class line, and the render carries no throw artefacts', () => {
		const metatags = sectionFor('Metatags');
		expect(metatags).toContain('#### Props');
		expect(metatags).not.toContain('Root class:');
		// A whole cell rendering as the literal token is the actual failure
		// mode (an unguarded `${row.note}` when a field is missing) — a bare
		// substring check would false-positive on legitimate prose, e.g.
		// Loading's "Omitted, undefined, or NaN ⇒ indeterminate." note.
		const rows = output.split('\n').filter((line) => line.startsWith('|'));
		for (const row of rows) {
			expect(row).not.toMatch(/(?<!\\)\|\s*(undefined|null|\[object Object\])\s*(?<!\\)\|/);
		}
	});
});

describe('renderLlmsFull — header and imports (Full-R8)', () => {
	it('starts with the title, carries both absolute URLs and the import surface, and ends with exactly one trailing newline', () => {
		expect(output.startsWith('# @hyzer-labs/ui — full reference')).toBe(true);
		expect(output).toContain(`${SITE}/llms.txt`);
		expect(output).toContain(`${SITE}/agents.md`);
		expect(output).toContain('import { Button, Modal, Combobox }');
		expect(output.endsWith('\n')).toBe(true);
		expect(output.endsWith('\n\n')).toBe(false);
	});
});

describe('renderLlmsFull — a11yLinks are absent (Decision 5)', () => {
	it("does not contain Skeleton's aria-busy MDN link", () => {
		expect(output).not.toContain(
			'developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-busy'
		);
	});
});

describe('renderLlmsIndex — unchanged apart from the new discovery line (Full-R2)', () => {
	it('still produces the strings the current route produces, plus the llms-full.txt line', () => {
		const index = renderLlmsIndex();
		expect(index).toContain('# @hyzer-labs/ui');
		expect(index).toContain('](https://design.hyzer.sh/docs)');
		expect(index).toContain('## Components');
		expect(index).toContain(`${SITE}/llms-full.txt`);
	});
});

// ---------------------------------------------------------------------------
// buildLlmsFullJson — the /llms-full.json companion
// ---------------------------------------------------------------------------

describe('buildLlmsFullJson', () => {
	const json = buildLlmsFullJson();
	// Round-tripped through JSON, the way the /llms-full.json route serves it —
	// proves the value is actually serializable (no undefined-swallowed shape
	// surprises) and gives every assertion below the same object a consumer
	// fetching the route would parse.
	const parsed = JSON.parse(JSON.stringify(json)) as typeof json;

	it('parses back to an object carrying site, imports, and a components array', () => {
		expect(typeof parsed.site).toBe('string');
		expect(typeof parsed.imports).toBe('string');
		expect(Array.isArray(parsed.components)).toBe(true);
	});

	it('has one component record per manifest component page, in order — the same count as the markdown file', () => {
		expect(parsed.components.map((c) => c.name)).toEqual(pageLabels);
		expect(parsed.components.length).toBe(pageLabels.length);
	});

	it("spot-checks Button's variant prop, its hooks, and Accordion's AccordionItem type", () => {
		const button = parsed.components.find((c) => c.name === 'Button')!;
		expect(button).toBeDefined();
		expect(button.props.some((p) => p.name === 'variant')).toBe(true);
		expect(button.hooks?.root).toBe('hz-button');
		expect(button.hooks?.attrs?.some((h) => h.name === 'data-variant')).toBe(true);
		expect(button.hooks?.props?.some((h) => h.name === '--hz-button-accent')).toBe(true);

		const accordion = parsed.components.find((c) => c.name === 'Accordion')!;
		expect(accordion).toBeDefined();
		const itemType = accordion.types.find((t) => t.name === 'AccordionItem');
		expect(itemType).toBeDefined();
		expect(itemType?.props.some((p) => p.name === 'id')).toBe(true);
	});

	it('a component with no styling contract (Metatags) round-trips with no hooks key at all', () => {
		const metatags = parsed.components.find((c) => c.name === 'Metatags')!;
		expect(metatags).toBeDefined();
		expect(metatags.hooks).toBeUndefined();
		// JSON.stringify drops an undefined-valued key outright rather than
		// serializing it — this is the assertion that actually catches a
		// component whose hooks entry was accidentally forced present.
		expect(Object.prototype.hasOwnProperty.call(metatags, 'hooks')).toBe(false);
	});

	it('carries the same importLine and site-relative route the markdown file resolves to an absolute URL', () => {
		const button = parsed.components.find((c) => c.name === 'Button')!;
		expect(button.importLine).toBe(componentDocs['Button'].importLine);
		expect(`${parsed.site}${button.route}`).toBe(`${SITE}/docs/components/button`);
	});

	it('every object serializes with a stable key order', () => {
		expect(Object.keys(json)).toEqual(['site', 'imports', 'components', 'foundation']);
		expect(Object.keys(json.components[0])).toEqual([
			'name',
			'group',
			'route',
			'description',
			'importLine',
			'props',
			'restNote',
			'types',
			'hooks',
			'a11yNote'
		]);
	});
});

// ---------------------------------------------------------------------------
// Foundation APIs (every runtime subpath module)
// ---------------------------------------------------------------------------

const loaders: Record<string, () => Promise<Record<string, unknown>>> = {
	'@hyzer-labs/ui/config': () => import('$lib/config'),
	'@hyzer-labs/ui/tokens': () => import('$lib/tokens'),
	'@hyzer-labs/ui/motion': () => import('$lib/motion'),
	'@hyzer-labs/ui/observers': () => import('$lib/observers'),
	'@hyzer-labs/ui/input': () => import('$lib/input'),
	'@hyzer-labs/ui/utils': () => import('$lib/utils')
};
const allEntries = foundationModules.flatMap((m) => m.entries.map((entry) => ({ m, entry })));

/** The slice of the output for one foundation entry, up to the next ## or ### heading. */
function foundationSectionFor(name: string): string {
	const start = output.indexOf(`\n### ${name}\n`, output.indexOf('\n## @hyzer-labs/ui/'));
	expect(start, `no ### ${name} heading found`).toBeGreaterThanOrEqual(0);
	const rest = output.slice(start + 1);
	const next = rest.slice(4).search(/\n#{2,3} /);
	return next === -1 ? rest : rest.slice(0, next + 4);
}

describe('foundation records — coverage against the live modules', () => {
	it('documents every runtime export of every subpath, and nothing that is not exported', async () => {
		const violations: string[] = [];
		for (const [subpath, load] of Object.entries(loaders)) {
			const live = Object.keys(await load()).sort();
			const docs = foundationModules.find((m) => m.subpath === subpath);
			if (!docs) {
				violations.push(`${subpath}: module is not documented`);
				continue;
			}
			const documented = docs.entries.map((e) => e.name).sort();
			for (const name of live) {
				if (!documented.includes(name)) violations.push(`${subpath}: ${name} is undocumented`);
			}
			for (const name of documented) {
				if (!live.includes(name)) violations.push(`${subpath}: ${name} is documented but missing`);
			}
		}
		for (const m of foundationModules) {
			if (!(m.subpath in loaders)) violations.push(`${m.subpath}: no loader in this test`);
		}
		expect(violations).toEqual([]);
	});

	it('every package.json subpath with a types condition is documented or deliberately excluded', () => {
		const excluded = ['.', './icons', './icons/*', './types'];
		const documented = foundationModules.map((m) => m.subpath.replace('@hyzer-labs/ui', '.'));
		const violations = Object.entries(pkg.exports as Record<string, unknown>)
			.filter(([, v]) => typeof v === 'object' && v !== null && 'types' in v)
			.map(([key]) => key)
			.filter((key) => !excluded.includes(key) && !documented.includes(key))
			.map((key) => `${key}: not documented and not excluded`);
		expect(violations).toEqual([]);
	});

	it('entry names are unique across all modules', () => {
		const names = allEntries.map(({ entry }) => entry.name);
		expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
	});

	it('every route is a manifest page', () => {
		const violations = allEntries
			.filter(({ entry }) => !allRoutes.includes(entry.route))
			.map(({ m, entry }) => `${m.subpath} ${entry.name}: ${entry.route}`);
		expect(violations).toEqual([]);
	});

	it('signature is present for every non-const entry and absent for every const entry', () => {
		const violations = allEntries
			.filter(({ entry }) => (entry.kind === 'const') === Boolean(entry.signature))
			.map(({ entry }) => `${entry.name} (${entry.kind})`);
		expect(violations).toEqual([]);
	});

	it('kind matches the live value', async () => {
		const violations: string[] = [];
		for (const [subpath, load] of Object.entries(loaders)) {
			const live = await load();
			const docs = foundationModules.find((m) => m.subpath === subpath);
			for (const entry of docs?.entries ?? []) {
				const value = live[entry.name];
				const isClass =
					typeof value === 'function' &&
					(value as { prototype?: unknown }).prototype instanceof Error;
				const ok =
					entry.kind === 'const'
						? typeof value !== 'function'
						: entry.kind === 'class'
							? isClass
							: typeof value === 'function';
				if (!ok) violations.push(`${subpath} ${entry.name}: kind ${entry.kind} does not match`);
			}
		}
		expect(violations).toEqual([]);
	});
});

describe('renderLlmsFull — foundation layout', () => {
	const moduleHeadings = lines.filter((l) => l.startsWith('## @hyzer-labs/ui/'));

	it('has one ## heading per module in registry order, after the last component group', () => {
		expect(moduleHeadings).toEqual(foundationModules.map((m) => `## ${m.subpath}`));
		const lastGroup = output.lastIndexOf(`\n## ${groupLabels[groupLabels.length - 1]}\n`);
		expect(output.indexOf(`\n${moduleHeadings[0]}\n`)).toBeGreaterThan(lastGroup);
	});

	it('lists each module entries as ### headings in order, with a derived import line', () => {
		for (const m of foundationModules) {
			const start = output.indexOf(`\n## ${m.subpath}\n`);
			const rest = output.slice(start + 1);
			const end = rest.slice(3).search(/\n## /);
			const section = end === -1 ? rest : rest.slice(0, end + 3);
			const headings = section
				.split('\n')
				.filter((l) => l.startsWith('### '))
				.map((l) => l.slice(4));
			expect(headings, m.subpath).toEqual(m.entries.map((e) => e.name));
			expect(section).toContain(
				`import { ${m.entries.map((e) => e.name).join(', ')} } from '${m.subpath}';`
			);
		}
	});

	it('every entry section carries its absolute docs URL', () => {
		for (const { entry } of allEntries) {
			expect(foundationSectionFor(entry.name), entry.name).toContain(`${SITE}${entry.route}`);
		}
	});

	it("reveal carries its signature, the RevealOptions table and the effect default 'fly'", () => {
		const reveal = foundationSectionFor('reveal');
		expect(reveal).toContain('reveal(options?: RevealOptions): (node: Element) => () => void');
		expect(reveal).toContain('#### RevealOptions');
		expect(reveal).toMatch(/\| `effect` \|.*\| `'fly'` \|/);
	});

	it('controls carries the ControlsOptions, Input and Frame tables and a take row', () => {
		const controls = foundationSectionFor('controls');
		for (const t of ['ControlsOptions', 'Input', 'Frame']) expect(controls).toContain(`#### ${t}`);
		expect(controls).toContain('| `take` |');
	});

	it('derives const signatures from the live exports', () => {
		expect(foundationSectionFor('space')).toContain('const space: { none, xs, sm, md, lg, xl }');
		expect(foundationSectionFor('prefix')).toContain("const prefix: '--hz'");
	});

	it('an entry with no params and no types has no empty Parameters heading', () => {
		const easeIn = foundationSectionFor('easeIn');
		expect(easeIn).not.toContain('#### Parameters');
	});

	it('ends with the link-only Foundation pages, exactly those no entry references', () => {
		const used = new Set(allEntries.map(({ entry }) => entry.route));
		const foundation = manifest.find((e) => isSection(e) && e.label === 'Foundation');
		const expected =
			foundation && isSection(foundation)
				? sectionPages(foundation).filter((p) => !used.has(p.href))
				: [];
		const heading = '## Foundation pages without a JavaScript API';
		if (expected.length === 0) {
			expect(output).not.toContain(heading);
			return;
		}
		const tail = output.slice(output.indexOf(heading)).trimEnd().split('\n');
		expect(tail.slice(2)).toEqual(
			expected.map((p) => `- [${p.label}](${SITE}${p.href}): ${p.description}`)
		);
	});
});

describe('buildLlmsFullJson — foundation', () => {
	const parsed = JSON.parse(JSON.stringify(buildLlmsFullJson())) as ReturnType<
		typeof buildLlmsFullJson
	>;

	it('has one record per entry in the same order as the text file', () => {
		const textNames = allEntries.map(({ entry }) => entry.name);
		expect(parsed.foundation.map((f) => f.name)).toEqual(textNames);
	});

	it('every record has keys in a stable order', () => {
		for (const f of parsed.foundation) {
			expect(Object.keys(f)).toEqual([
				'name',
				'module',
				'kind',
				'route',
				'signature',
				'summary',
				'params',
				'types'
			]);
		}
	});

	it('reveal carries its signature and a RevealOptions type; consts carry derived signatures', () => {
		const reveal = parsed.foundation.find((f) => f.name === 'reveal')!;
		expect(reveal.signature).toContain('reveal(options?: RevealOptions)');
		expect(reveal.types.some((t) => t.name === 'RevealOptions')).toBe(true);
		expect(parsed.foundation.find((f) => f.name === 'prefix')!.signature).toBe(
			"const prefix: '--hz'"
		);
		expect(parsed.foundation.find((f) => f.name === 'easeIn')!.params).toEqual([]);
	});
});

describe('foundation records — copy guard', () => {
	it('contain no spec numbers, private names or em dashes', () => {
		const banned = /specs\/|\bR\d+\b|Rust|Godot|heffdotdev|—/;
		const bannedNoDash = /specs\/|\bR\d+\b|Rust|Godot|heffdotdev/;
		const violations: string[] = [];
		const check = (where: string, text: string | undefined, re = banned) => {
			if (text && re.test(text)) violations.push(`${where}: ${text}`);
		};
		for (const m of foundationModules) {
			check(m.subpath, m.summary);
			for (const e of m.entries) {
				check(e.name, e.summary);
				check(e.name, e.signature);
				for (const t of [{ name: '', props: e.params ?? [] }, ...(e.types ?? [])]) {
					for (const row of t.props) {
						check(`${e.name}.${row.name}`, row.name);
						check(`${e.name}.${row.name}`, row.type);
						check(`${e.name}.${row.name}`, row.note);
						check(`${e.name}.${row.name} default`, row.default, bannedNoDash);
					}
				}
			}
		}
		expect(violations).toEqual([]);
	});
});

describe('foundation discovery', () => {
	it('the index and AGENTS.md carry the new llms-full line, and the imports mention tokens', () => {
		const line = "every subpath module's functions and options, in one file";
		expect(renderLlmsIndex()).toContain(line);
		expect(renderAgentsMd()).toContain(line);
		expect(importSurface).toContain("@hyzer-labs/ui/tokens'");
	});
});
