/**
 * Shared renderer behind `/llms.txt` and `/llms-full.txt` — the `agentRules.ts`
 * shape one directory over: plain data + render functions under `src/docs/`,
 * consumed by thin SvelteKit routes. One source serves both, plus a future
 * node process that is not SvelteKit (a headless reader of the same
 * registries), because nothing here touches `fs`, `$app/*`, or `Response`.
 *
 * `renderLlmsFull()` and `buildLlmsFullJson()` both walk the manifest's
 * `Components` section and read `componentDocs` / `hooks` for each page —
 * neither contains a component name, prop, type, default, note, hook, class,
 * description, or URL literally. Everything they produce is derived, so
 * neither can drift from the pages a human reads; `llms.spec.ts` holds both
 * against the same data they are built from. The two share one walk
 * (`componentGroups()` below) rather than each re-deriving the component
 * list, so the markdown file and the JSON file can never index a different
 * set of components from one another.
 *
 * The foundation half (every runtime subpath module's functions, options and
 * token objects) reads the curated records in `src/docs/data/foundation/`
 * through `foundationEntries()`, the same one-walk rule. Those records are
 * held to the live modules by `llms.spec.ts`: an undocumented export or a
 * documented ghost fails the test.
 */
import { componentDocs, type ComponentDoc } from './data/index.js';
import {
	REST_NOTE_DEFAULT,
	type FoundationEntry,
	type FoundationKind,
	type FoundationModule
} from './data/types.js';
import { foundationModules } from './data/foundation/index.js';
import * as config from '$lib/config';
import * as tokens from '$lib/tokens';
import * as motion from '$lib/motion';
import * as observers from '$lib/observers';
import * as input from '$lib/input';
import * as utils from '$lib/utils';
import type { PropRow } from './PropsTable.svelte';
import type { TypeTable } from './DocPage.svelte';
import { hooks, type ComponentHooks, type HookRow } from './hooks';
import { importSurface } from './agentRules';
import {
	isSection,
	isGrouped,
	manifest,
	sectionPages,
	type ManifestPage,
	type ManifestGroupedSection
} from './manifest';

export const SITE = 'https://design.hyzer.sh';

export type { FoundationKind };

/** Live namespaces behind each documented subpath, for derived `const` signatures. */
const namespaces: Record<string, Record<string, unknown>> = {
	'@hyzer-labs/ui/config': config,
	'@hyzer-labs/ui/tokens': tokens,
	'@hyzer-labs/ui/motion': motion,
	'@hyzer-labs/ui/observers': observers,
	'@hyzer-labs/ui/input': input,
	'@hyzer-labs/ui/utils': utils
};

const INDEX_INTRO = [
	'# @hyzer-labs/ui',
	'',
	'> A headless, accessible Svelte 5 component library. Components ship behavior,',
	'> structure and accessibility — every visual decision is yours. A token engine',
	'> generates the CSS custom properties and grades every color pairing against',
	'> WCAG AA; named themes scope to any element, not just the document root.',
	'',
	'Install with `pnpm add @hyzer-labs/ui`. Components import from the package root;',
	'the token engine, motion helpers, observers, input, icons, utilities and types each have',
	'their own subpath. See the Agents page for the conventions that keep generated',
	'code correct.',
	'',
	`Every component's props and styling hooks, and every subpath module's functions and options, in one file: ${SITE}/llms-full.txt`,
	`The same reference as JSON, for keyed lookup rather than reading straight through: ${SITE}/llms-full.json`,
	''
].join('\n');

/** `- [Title](absolute url): description` — one line per page. */
export function pageLink(page: ManifestPage): string {
	return `- [${page.label}](${SITE}${page.href}): ${page.description}`;
}

/**
 * The llms.txt index (llmstxt.org), built from the same manifest that renders
 * the sidebar — so a page cannot exist in the nav and be missing here, and a
 * description cannot drift from the one the page displays.
 */
export function renderLlmsIndex(): string {
	const parts: string[] = [INDEX_INTRO];

	const standalone = manifest.filter((e): e is ManifestPage => !isSection(e));
	if (standalone.length > 0) {
		parts.push('## Start here', '', ...standalone.map(pageLink), '');
	}

	for (const entry of manifest) {
		if (!isSection(entry)) continue;
		parts.push(`## ${entry.label}`, '');
		if (isGrouped(entry)) {
			// Group bands are presentational in the sidebar, but they carry real
			// meaning for a reader scanning by category — keep them as sub-headings.
			for (const group of entry.groups) {
				parts.push(`### ${group.label}`, '', ...group.pages.map(pageLink), '');
			}
		} else {
			parts.push(...sectionPages(entry).map(pageLink), '');
		}
	}

	return parts.join('\n');
}

/**
 * One value in a markdown table cell: escapes `|` (union types are the common
 * case), collapses any newline or run of whitespace to a single space so a
 * multi-line note cannot break the row, and trims. Text outside tables (a
 * description, an a11y note) is never passed through this — that is where
 * multi-paragraph prose is legal.
 */
function cell(value: string): string {
	return value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

/** A sanitised cell, wrapped in backticks — for names, types, defaults, values. */
function code(value: string): string {
	return '`' + cell(value) + '`';
}

function propsTable(rows: PropRow[], firstHeader = 'Prop'): string[] {
	const lines = [`| ${firstHeader} | Type | Default | Notes |`, '| --- | --- | --- | --- |'];
	for (const row of rows) {
		lines.push(
			`| ${code(row.name)} | ${code(row.type)} | ${code(row.default)} | ${row.note ? cell(row.note) : ''} |`
		);
	}
	return lines;
}

function hookTable(firstHeader: string, rows: HookRow[]): string[] {
	const lines = [`| ${firstHeader} | Values | Notes |`, '| --- | --- | --- |'];
	for (const row of rows) {
		lines.push(`| ${code(row.name)} | ${code(row.values)} | ${cell(row.note)} |`);
	}
	return lines;
}

/** One component's section — every block whose source data is absent is omitted whole. */
function componentSection(page: ManifestPage, doc: ComponentDoc): string[] {
	const out: string[] = [
		`### ${page.label}`,
		'',
		page.description,
		'',
		`Docs: ${SITE}${page.href}`,
		'',
		'```ts',
		doc.importLine,
		'```',
		''
	];

	if (doc.props && doc.props.length > 0) {
		out.push('#### Props', '', ...propsTable(doc.props), '');
		if (doc.restNote !== false) out.push(doc.restNote ?? REST_NOTE_DEFAULT, '');
		for (const type of doc.types ?? []) {
			out.push(`#### ${type.name}`, '', ...propsTable(type.props), '');
		}
	}

	const h = hooks[page.label];
	if (h) {
		out.push('#### Styling', '', `Root class: \`${h.root}\``, '');
		if (h.warning) out.push(`> ${h.warning}`, '');
		if (h.attrs && h.attrs.length > 0) out.push(...hookTable('Attribute', h.attrs), '');
		if (h.props && h.props.length > 0) out.push(...hookTable('Custom property', h.props), '');
		if (h.parts && h.parts.length > 0) out.push(...hookTable('Part', h.parts), '');
	}

	if (doc.a11yNote) {
		out.push('#### Accessibility', '', doc.a11yNote, '');
	}

	return out;
}

/** One documented component page inside one manifest group — the pairing both renderers walk. */
interface ComponentGroup {
	label: string;
	pages: { page: ManifestPage; doc: ComponentDoc }[];
}

/**
 * The manifest's `Components` section, group by group, page by page, in
 * manifest order, with each page's `componentDocs` entry attached. A page
 * with no entry is dropped rather than throwing — data.spec.ts fails first,
 * so a red test is the failure mode, not a build crash. `renderLlmsFull()`
 * and `buildLlmsFullJson()` both read this instead of each re-deriving the
 * component list, so they cannot index different components from each other.
 */
function componentGroups(): ComponentGroup[] {
	const componentsSection = manifest.find(
		(e): e is ManifestGroupedSection => isSection(e) && isGrouped(e) && e.label === 'Components'
	);
	if (!componentsSection) return [];
	return componentsSection.groups.map((group) => ({
		label: group.label,
		pages: group.pages
			.map((page) => ({ page, doc: componentDocs[page.label] }))
			.filter((entry): entry is { page: ManifestPage; doc: ComponentDoc } => Boolean(entry.doc))
	}));
}

/** One foundation entry with its module and its signature resolved. */
interface FoundationWalkEntry {
	module: string;
	moduleSummary: string;
	entry: FoundationEntry;
	signature: string;
}

/**
 * A `const` export's signature, derived from the live value: a string prints
 * its single-quoted value, a number its digits, an object lists its top-level keys.
 * Values of objects are not printed: the names are what generated code needs.
 */
function constSignature(name: string, value: unknown): string {
	if (value !== null && typeof value === 'object') {
		return `const ${name}: { ${Object.keys(value).join(', ')} }`;
	}
	return `const ${name}: ${typeof value === 'string' ? `'${value}'` : String(value)}`;
}

/**
 * Every foundation entry, module by module, in registry order, with its
 * signature resolved (curated for functions, derived for consts).
 * `renderLlmsFull()` and `buildLlmsFullJson()` both read this, so the two
 * files cannot disagree.
 */
function foundationEntries(): FoundationWalkEntry[] {
	return foundationModules.flatMap((mod) =>
		mod.entries.map((entry) => ({
			module: mod.subpath,
			moduleSummary: mod.summary,
			entry,
			signature:
				entry.kind === 'const'
					? constSignature(entry.name, namespaces[mod.subpath]?.[entry.name])
					: (entry.signature ?? '')
		}))
	);
}

const KIND_LABEL: Record<FoundationKind, string> = {
	function: 'Function',
	attachment: 'Attachment',
	transition: 'Transition',
	const: 'Constant',
	class: 'Class'
};

function foundationSection(mod: FoundationModule): string[] {
	const out: string[] = [
		`## ${mod.subpath}`,
		'',
		mod.summary,
		'',
		'```ts',
		`import { ${mod.entries.map((e) => e.name).join(', ')} } from '${mod.subpath}';`,
		'```',
		''
	];
	for (const { entry, signature } of foundationEntries().filter((f) => f.module === mod.subpath)) {
		out.push(
			`### ${entry.name}`,
			'',
			`${KIND_LABEL[entry.kind]}. Docs: ${SITE}${entry.route}`,
			'',
			'```ts',
			signature,
			'```',
			'',
			entry.summary,
			''
		);
		if (entry.params && entry.params.length > 0) {
			out.push('#### Parameters', '', ...propsTable(entry.params, 'Name'), '');
		}
		for (const type of entry.types ?? []) {
			out.push(`#### ${type.name}`, '', ...propsTable(type.props, 'Name'), '');
		}
	}
	return out;
}

/** Foundation manifest pages no entry's route points at (CSS-only pages). */
function linkOnlyFoundationPages(): ManifestPage[] {
	const used = new Set(foundationModules.flatMap((m) => m.entries.map((e) => e.route)));
	const section = manifest.find((e) => isSection(e) && e.label === 'Foundation');
	if (!section || !isSection(section)) return [];
	return sectionPages(section).filter((p) => !used.has(p.href));
}

/**
 * The llms-full.txt companion: every component's props, styling hooks, and
 * accessibility notes, walked in manifest order (group by group, page by
 * page) so related components stay next to each other for a model reading
 * straight through.
 */
export function renderLlmsFull(): string {
	const parts: string[] = [
		'# @hyzer-labs/ui — full reference',
		'',
		"> Every component's props, styling hooks and accessibility notes, and the functions and options of every subpath module, in one file.",
		'> Generated from the same data that renders the documentation site.',
		'',
		`Index of every documentation page: ${SITE}/llms.txt`,
		`Conventions for coding agents: ${SITE}/agents.md`,
		'',
		'## Imports',
		'',
		'```ts',
		importSurface,
		'```',
		''
	];

	for (const group of componentGroups()) {
		parts.push(`## ${group.label}`, '');
		for (const { page, doc } of group.pages) {
			parts.push(...componentSection(page, doc));
		}
	}

	for (const mod of foundationModules) parts.push(...foundationSection(mod));

	const linkOnly = linkOnlyFoundationPages();
	if (linkOnly.length > 0) {
		parts.push('## Foundation pages without a JavaScript API', '', ...linkOnly.map(pageLink), '');
	}

	return parts.join('\n');
}

/** The JSON companion's per-component record — one entry in `LlmsFullJson['components']`. */
export interface LlmsFullJsonComponent {
	name: string;
	group: string;
	/** Site-relative — join with `LlmsFullJson.site` for the absolute docs URL. */
	route: string;
	description: string;
	importLine: string;
	props: PropRow[];
	/** How unlisted props behave; absent for a component with no rest spread. */
	restNote?: string;
	/** Supporting item/option types (empty when the component has none). */
	types: TypeTable[];
	/** Absent for a component with no styling contract (e.g. Metatags). */
	hooks?: ComponentHooks;
	a11yNote?: string;
}

/** The JSON companion's per-export record for the subpath modules. */
export interface LlmsFullJsonFoundationEntry {
	name: string;
	/** For example `@hyzer-labs/ui/motion`. */
	module: string;
	kind: FoundationKind;
	/** Site-relative, like components. */
	route: string;
	/** For a constant, the form derived from the live export. */
	signature: string;
	summary: string;
	params: PropRow[];
	types: TypeTable[];
}

/** The shape `/llms-full.json` serves. */
export interface LlmsFullJson {
	site: string;
	/** The same import surface `## Imports` carries in llms-full.txt, verbatim. */
	imports: string;
	components: LlmsFullJsonComponent[];
	foundation: LlmsFullJsonFoundationEntry[];
}

/**
 * The `llms-full.json` companion: the same component walk as
 * `renderLlmsFull()`, structured for keyed lookup (`components.find(c =>
 * c.name === 'Button')`) rather than reading straight through. Both read
 * `componentGroups()`, so a component that appears in one appears in the
 * other, with the same data.
 */
export function buildLlmsFullJson(): LlmsFullJson {
	const components: LlmsFullJsonComponent[] = [];
	for (const group of componentGroups()) {
		for (const { page, doc } of group.pages) {
			components.push({
				name: page.label,
				group: group.label,
				route: page.href,
				description: page.description,
				importLine: doc.importLine,
				props: doc.props ?? [],
				restNote: doc.restNote === false ? undefined : (doc.restNote ?? REST_NOTE_DEFAULT),
				types: doc.types ?? [],
				hooks: hooks[page.label],
				a11yNote: doc.a11yNote
			});
		}
	}
	const foundation: LlmsFullJsonFoundationEntry[] = foundationEntries().map(
		({ module, entry, signature }) => ({
			name: entry.name,
			module,
			kind: entry.kind,
			route: entry.route,
			signature,
			summary: entry.summary,
			params: entry.params ?? [],
			types: entry.types ?? []
		})
	);
	return { site: SITE, imports: importSurface, components, foundation };
}
