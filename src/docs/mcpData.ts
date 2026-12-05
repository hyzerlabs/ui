/**
 * The data file behind the MCP server: everything an agent can look up, in
 * one JSON document, built from the same registries as `/llms-full.json` and
 * `/search-index.json`. Same posture as llms.ts and searchIndex.ts: a pure
 * module with no `fs`, no SvelteKit import and no `Response`, so the
 * generator script, the prerendered route and a plain vitest test can all
 * call it.
 *
 * Nothing is authored here. The export map is the one input the registries
 * cannot produce (type-only exports leave no runtime trace), so the caller
 * supplies it from the library source (see exportMap.node.ts).
 */
import {
	buildLlmsFullJson,
	SITE,
	type LlmsFullJsonComponent,
	type LlmsFullJsonFoundationEntry
} from './llms';
import { buildSearchIndex, type SearchRecord } from './searchIndex';
import { renderAgentsMd } from './agentRules';
import { foundationModules } from './data/foundation/index.js';
import { intent } from '$lib/tokens';

export interface McpData {
	/** The @hyzer-labs/ui version this data describes. */
	version: string;
	site: string;
	components: LlmsFullJsonComponent[];
	foundations: LlmsFullJsonFoundationEntry[];
	/** One entry per subpath module, in import-surface order. */
	modules: { name: string; summary: string; exports: string[] }[];
	search: SearchRecord[];
	agentsMd: string;
	/** Package export key (`.`, `./config`, `./theme/*.css`) to exported names. */
	exports: Record<string, string[]>;
	/** Built-in Intent names. */
	intents: string[];
}

export function buildMcpData(
	sources: Record<string, string>,
	version: string,
	exports: Record<string, string[]>
): McpData {
	const llms = buildLlmsFullJson();
	return {
		version,
		site: SITE,
		components: llms.components,
		foundations: llms.foundation,
		modules: foundationModules.map((m) => ({
			name: m.subpath,
			summary: m.summary,
			exports: m.entries.map((e) => e.name)
		})),
		search: buildSearchIndex(sources),
		agentsMd: renderAgentsMd(),
		exports,
		intents: Object.keys(intent)
	};
}
