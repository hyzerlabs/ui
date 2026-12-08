/**
 * Markdown renderers for the llms-full reference, working on the JSON
 * records `buildLlmsFullJson()` produces rather than on the registries. That
 * makes them usable anywhere the records are: llms.ts renders the site's
 * llms-full.txt with them, and the MCP server renders `get_reference` answers
 * from the data file with the same code, so the two read identically.
 *
 * No registry, `fs`, SvelteKit or `Response` import: types only.
 */
import type { PropRow } from './PropsTable.svelte';
import type { HookRow } from './hooks';
import type { FoundationKind } from './data/types.js';
import type { LlmsFullJsonComponent, LlmsFullJsonFoundationEntry } from './llms';

/**
 * One value in a markdown table cell: escapes `|` (union types are the common
 * case), collapses any newline or run of whitespace to a single space so a
 * multi-line note cannot break the row, and trims. Text outside tables (a
 * description, an a11y note) is never passed through this — that is where
 * multi-paragraph prose is legal.
 */
export function cell(value: string): string {
	return value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

/** A sanitised cell, wrapped in backticks — for names, types, defaults, values. */
export function code(value: string): string {
	return '`' + cell(value) + '`';
}

export function propsTable(rows: PropRow[], firstHeader = 'Prop'): string[] {
	const lines = [`| ${firstHeader} | Type | Default | Notes |`, '| --- | --- | --- | --- |'];
	for (const row of rows) {
		lines.push(
			`| ${code(row.name)} | ${code(row.type)} | ${code(row.default)} | ${cell([row.required ? 'Required.' : '', row.note ?? ''].join(' '))} |`
		);
	}
	return lines;
}

export function hookTable(firstHeader: string, rows: HookRow[]): string[] {
	const lines = [`| ${firstHeader} | Values | Notes |`, '| --- | --- | --- |'];
	for (const row of rows) {
		lines.push(`| ${code(row.name)} | ${code(row.values)} | ${cell(row.note)} |`);
	}
	return lines;
}

/** One component's section — every block whose source data is absent is omitted whole. */
export function renderComponentSection(c: LlmsFullJsonComponent, site: string): string[] {
	const out: string[] = [
		`### ${c.name}`,
		'',
		c.description,
		'',
		`Docs: ${site}${c.route}`,
		'',
		'```ts',
		c.importLine,
		'```',
		''
	];

	if (c.props.length > 0) {
		out.push('#### Props', '', ...propsTable(c.props), '');
		if (c.restNote) out.push(c.restNote, '');
		for (const type of c.types) {
			out.push(`#### ${type.name}`, '', ...propsTable(type.props), '');
		}
	}

	const h = c.hooks;
	if (h) {
		out.push('#### Styling', '', `Root class: \`${h.root}\``, '');
		if (h.warning) out.push(`> ${h.warning}`, '');
		if (h.attrs && h.attrs.length > 0) out.push(...hookTable('Attribute', h.attrs), '');
		if (h.props && h.props.length > 0) out.push(...hookTable('Custom property', h.props), '');
		if (h.parts && h.parts.length > 0) out.push(...hookTable('Part', h.parts), '');
	}

	if (c.a11yNote) {
		out.push('#### Accessibility', '', c.a11yNote, '');
	}

	return out;
}

const KIND_LABEL: Record<FoundationKind, string> = {
	function: 'Function',
	attachment: 'Attachment',
	transition: 'Transition',
	const: 'Constant',
	class: 'Class'
};

/** One subpath module's section: its import line, then each export. */
export function renderFoundationSection(
	subpath: string,
	summary: string,
	entries: LlmsFullJsonFoundationEntry[],
	site: string
): string[] {
	const out: string[] = [
		`## ${subpath}`,
		'',
		summary,
		'',
		'```ts',
		`import { ${entries.map((e) => e.name).join(', ')} } from '${subpath}';`,
		'```',
		''
	];
	for (const entry of entries) {
		out.push(
			`### ${entry.name}`,
			'',
			`${KIND_LABEL[entry.kind]}. Docs: ${site}${entry.route}`,
			'',
			'```ts',
			entry.signature,
			'```',
			'',
			entry.summary,
			''
		);
		if (entry.params.length > 0) {
			out.push('#### Parameters', '', ...propsTable(entry.params, 'Name'), '');
		}
		for (const type of entry.types) {
			out.push(`#### ${type.name}`, '', ...propsTable(type.props, 'Name'), '');
		}
	}
	return out;
}
