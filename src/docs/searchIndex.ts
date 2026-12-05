/**
 * The search index behind the docs command palette — page records with their
 * manifest description, one record per prose-page section, and every
 * component's prop and styling-hook vocabulary — plus the fielded scorer
 * that ranks them.
 *
 * Same posture as llms.ts: a pure module under src/docs/ with no
 * `fs`, no SvelteKit app-module import, no other SvelteKit import, and no
 * `Response`. `buildSearchIndex()`
 * takes its page sources as an argument rather than reading them itself, so a
 * plain vitest test can call it today, and a later node process (a planned
 * MCP `search_docs` tool) can call it too, reading the same files with `fs`
 * instead of a glob. `src/routes/search-index.json/+server.ts` is the thin
 * SvelteKit wrapper that supplies the glob and prerenders the result.
 *
 * `buildSearchIndex()` walks the same manifest as llms.ts's `renderLlmsFull()`
 * and reads the same `componentDocs` / `hooks` registries — it contains no
 * component name, prop, hook, page label, description, route or heading text
 * literally, other than the two skipped generic heading names and the
 * breadcrumb separator. Everything it emits is derived, so it cannot drift
 * from the pages a reader sees; `searchIndex.spec.ts` holds it against the
 * same data it is built from.
 */
import { componentDocs, type ComponentDoc } from './data/index.js';
import { hooks, type ComponentHooks } from './hooks';
import { isSection, isGrouped, manifest, type ManifestPage } from './manifest';

import type { SearchRecord } from './searchScore';
export { searchDocs, type SearchRecord, type SearchHit } from './searchScore';

// ---------------------------------------------------------------------------
// buildSearchIndex
// ---------------------------------------------------------------------------

// The two generic section headings DocPage.svelte would otherwise repeat as
// noise: eleven Patterns pages each carry a "Demo" and a "Source" heading,
// which would be the noisiest twenty-two records in the index.
// Every other heading — Requirements, Overview, Accessibility — is real and
// page-specific, and stays.
const SKIPPED_HEADINGS = new Set(['Demo', 'Source']);

/** Keeps first-seen order while dropping repeats. */
function dedupe(names: string[]): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const name of names) {
		if (!seen.has(name)) {
			seen.add(name);
			out.push(name);
		}
	}
	return out;
}

/** Every prop name a component page documents, including supporting types. */
function propNames(doc: ComponentDoc): string[] {
	const names = (doc.props ?? []).map((row) => row.name);
	for (const type of doc.types ?? []) names.push(...type.props.map((row) => row.name));
	return dedupe(names);
}

/** Every styling-hook name a component page documents: root, attrs, props, parts. */
function hookNames(entry: ComponentHooks): string[] {
	const names = [
		entry.root,
		...(entry.attrs ?? []).map((row) => row.name),
		...(entry.props ?? []).map((row) => row.name),
		...(entry.parts ?? []).map((row) => row.name)
	];
	return dedupe(names);
}

/**
 * Strips inner tags, decodes the five HTML entities these pages use, and
 * collapses whitespace runs to one space.
 */
function cleanHeadingText(raw: string): string {
	const stripped = raw.replace(/<[^>]+>/g, '');
	const decoded = stripped
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'");
	return decoded.replace(/\s+/g, ' ').trim();
}

// Every real section heading in these pages carries `id` as its only
// attribute (`aria-labelledby` points at it) — demo/sample headings never
// carry one at all, which is the whole discriminator.
const HEADING_RE = /<h([23]) id="([^"]*)">([\s\S]*?)<\/h\1>/g;

/** One heading record per real h2/h3 in a prose page's raw source. */
function headingRecords(source: string, page: ManifestPage, context: string): SearchRecord[] {
	const records: SearchRecord[] = [];
	for (const match of source.matchAll(HEADING_RE)) {
		const id = match[2];
		const label = cleanHeadingText(match[3]);
		// A fabricated id/text ({#each}-generated) or leftover markup after
		// cleaning is worse than a missing record.
		if (/[{<>]/.test(id) || /[{<>]/.test(label)) continue;
		if (SKIPPED_HEADINGS.has(label)) continue;
		records.push({
			kind: 'heading',
			label,
			context,
			href: `${page.href}#${id}`,
			page: page.label
		});
	}
	return records;
}

/**
 * Walks the manifest and derives every search record. `sources` is every
 * prose page's raw source, keyed by its Vite module id — the shape Vite's
 * eager, raw-query glob import of every docs `+page.svelte` produces (see
 * the route for the exact call). The route supplies it; a future node
 * process could supply the same shape read with `fs` instead.
 *
 * The breadcrumb `context` string is the one `src/routes/docs/+layout.svelte`
 * used to build inline (`'Foundation'`, `'Components · Forms'`, `''` for
 * standalone pages) — moved here rather than duplicated a second time.
 */
export function buildSearchIndex(sources: Record<string, string>): SearchRecord[] {
	const records: SearchRecord[] = [];

	function pushPage(page: ManifestPage, context: string, isComponent: boolean) {
		const record: SearchRecord = {
			kind: 'page',
			label: page.label,
			context,
			href: page.href,
			description: page.description
		};

		if (isComponent) {
			const doc = componentDocs[page.label];
			if (doc) {
				const props = propNames(doc);
				if (props.length > 0) record.props = props;
			}
			const hookEntry = hooks[page.label];
			if (hookEntry) {
				const names = hookNames(hookEntry);
				if (names.length > 0) record.hooks = names;
			}
			records.push(record);
			// Component pages have no headings of their own — DocPage.svelte
			// emits the same five for every one (Import/Demo/Props/Theme
			// hooks/Accessibility), so heading records would be fifty copies
			// of the same noise. Components are indexed by field instead.
			return;
		}

		records.push(record);
		const source = sources[`/src/routes${page.href}/+page.svelte`];
		if (source) records.push(...headingRecords(source, page, context));
	}

	for (const entry of manifest) {
		if (!isSection(entry)) {
			pushPage(entry, '', false);
			continue;
		}
		if (isGrouped(entry)) {
			for (const group of entry.groups) {
				const context = `${entry.label} · ${group.label}`;
				for (const page of group.pages) pushPage(page, context, true);
			}
		} else {
			for (const page of entry.children) pushPage(page, entry.label, false);
		}
	}

	return records;
}
