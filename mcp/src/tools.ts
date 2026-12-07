/**
 * The tools as pure functions of `(data, args)`. server.ts registers them
 * with the SDK; the tests call them directly.
 */
import { searchDocs } from '../../src/docs/searchScore';
import { renderComponentSection, renderFoundationSection } from '../../src/docs/llmsRender';
import { parseColor } from '../../src/lib/utils/color';
import { contrastRatio, bestLevel, bestLevelLarge } from '../../src/lib/utils/contrast';
import type { McpData } from './data.js';
import { distance as editDistance } from './distance.js';

export interface ToolResult<T> {
	text: string;
	structured: T;
	isError?: boolean;
}

export interface ListComponentsOutput {
	components: { name: string; group: string; description: string; importLine: string }[];
	foundations: { name: string; description: string; importLine: string }[];
}

export function listComponents(data: McpData): ToolResult<ListComponentsOutput> {
	const components = data.components.map((c) => ({
		name: c.name,
		group: c.group,
		description: c.description,
		importLine: c.importLine
	}));
	const foundations = data.modules.map((m) => ({
		name: m.name,
		description: m.summary,
		importLine: `import { ${m.exports.join(', ')} } from '${m.name}';`
	}));
	const text = [
		'## Components',
		...components.map((c) => `- ${c.name} (${c.group}): ${c.description}`),
		'',
		'## Subpath modules',
		...foundations.map((f) => `- ${f.name}: ${f.description}`)
	].join('\n');
	return { text, structured: { components, foundations } };
}

export interface SearchHitOut {
	label: string;
	context: string;
	url: string;
}

/**
 * Search ignores words after this many. Every word must match, so extra
 * words could only narrow the results.
 */
const MAX_QUERY_WORDS = 20;

export function search(data: McpData, query: string, limit = 10): SearchHitOut[] {
	const words = query.trim().split(/\s+/).slice(0, MAX_QUERY_WORDS).join(' ');
	return searchDocs(data.search, words, limit).map((h) => ({
		label: h.label,
		context: h.context,
		url: data.site + h.href
	}));
}

export interface GetReferenceOutput {
	name: string;
	kind: 'component' | 'module';
	url: string;
	markdown: string;
}

export function getReference(
	data: McpData,
	name: string
): ToolResult<GetReferenceOutput | { hits: SearchHitOut[] }> {
	const wanted = name
		.trim()
		.toLowerCase()
		.replace(/^@hyzer-labs\/ui\//, '');
	const component = data.components.find((c) => c.name.toLowerCase() === wanted);
	if (component) {
		const markdown = renderComponentSection(component, data.site).join('\n');
		return {
			text: markdown,
			structured: {
				name: component.name,
				kind: 'component',
				url: data.site + component.route,
				markdown
			}
		};
	}
	const mod = data.modules.find(
		(m) => m.name.toLowerCase().replace(/^@hyzer-labs\/ui\//, '') === wanted
	);
	if (mod) {
		const entries = data.foundations.filter((f) => f.module === mod.name);
		const markdown = renderFoundationSection(mod.name, mod.summary, entries, data.site).join('\n');
		return {
			text: markdown,
			structured: {
				name: mod.name,
				kind: 'module',
				url: data.site + (entries[0]?.route ?? '/docs'),
				markdown
			}
		};
	}
	// Search is substring-only, so a typo ("Buton") finds nothing there: names
	// within two edits come first, then whatever search finds.
	const near = data.components
		.filter((c) => editDistance(c.name.toLowerCase(), wanted) <= 2)
		.map((c) => ({ label: c.name, context: c.group, url: data.site + c.route }));
	const hits = [...near, ...search(data, name, 3)]
		.filter((h, i, all) => all.findIndex((o) => o.url === h.url) === i)
		.slice(0, 3);
	const suggestions = hits.length
		? ` Closest matches: ${hits.map((h) => `${h.label} (${h.url})`).join('; ')}.`
		: ' Call list_components to see what exists.';
	return {
		text: `No component or module named "${name}".${suggestions}`,
		structured: { hits },
		isError: true
	};
}

export function searchTool(
	data: McpData,
	query: string,
	limit = 10
): ToolResult<{ hits: SearchHitOut[] }> {
	const hits = search(data, query, limit);
	const text = hits.length
		? hits.map((h) => `- ${h.label} (${h.context || 'docs'}): ${h.url}`).join('\n')
		: `No results for "${query}".`;
	return { text, structured: { hits } };
}

export interface ContrastOutput {
	ratio: number;
	normal: 'AAA' | 'AA' | 'fail';
	large: 'AAA' | 'AA' | 'fail';
	clipped: boolean;
}

export function checkContrast(
	foreground: string,
	background: string
): ToolResult<ContrastOutput | { error: string }> {
	for (const [argName, value] of [
		['foreground', foreground],
		['background', background]
	] as const) {
		if (!parseColor(value)) {
			const error = `Could not parse ${argName} "${value}" as a color.`;
			return { text: error, structured: { error }, isError: true };
		}
	}
	const clipped = Boolean(parseColor(foreground)?.clipped || parseColor(background)?.clipped);
	const ratio = Math.round(contrastRatio(foreground, background) * 100) / 100;
	const level = bestLevel(contrastRatio(foreground, background));
	const normal = level === 'AA Large' || level === 'Fail' ? 'fail' : level;
	const largeLevel = bestLevelLarge(contrastRatio(foreground, background));
	const large = largeLevel === 'Fail' ? 'fail' : largeLevel;
	const lines = [`Contrast ${ratio}:1. Normal text: ${normal}. Large text: ${large}.`];
	if (clipped) {
		lines.push(
			'One color is outside sRGB, so it was graded on its sRGB equivalent, the same way the hyzer generate command does.'
		);
	}
	return { text: lines.join('\n'), structured: { ratio, normal, large, clipped } };
}
