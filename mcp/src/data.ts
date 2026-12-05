/**
 * The shape of mcp-data.json, as far as this package reads it. Mirrors
 * `McpData` in the UI repo's `src/docs/mcpData.ts` (the producer); kept as a
 * structural copy so this package has no build-time tie to the docs source.
 */
import type { LlmsFullJsonComponent, LlmsFullJsonFoundationEntry } from '../../src/docs/llms';
import type { SearchRecord } from '../../src/docs/searchScore';

export type { LlmsFullJsonComponent, LlmsFullJsonFoundationEntry, SearchRecord };

export interface McpData {
	version: string;
	site: string;
	components: LlmsFullJsonComponent[];
	foundations: LlmsFullJsonFoundationEntry[];
	modules: { name: string; summary: string; exports: string[] }[];
	search: SearchRecord[];
	agentsMd: string;
	exports: Record<string, string[]>;
	intents: string[];
}

export type DataSourceKind = 'project' | 'bundled' | 'site';

/** Where the data came from, and what the project has installed (when known). */
export interface DataSource {
	data: McpData;
	source: DataSourceKind;
	installedVersion?: string;
	/** Set when the data could not be loaded: every tool answers with this as an error. */
	unavailable?: string;
}

/** The one line every tool result ends with. */
export function versionNote({ data, source, installedVersion }: DataSource): string {
	const base = `Reference for @hyzer-labs/ui ${data.version}`;
	if (source === 'project') return `${base} (from the installed package).`;
	if (source === 'site') return `${base} (from design.hyzer.sh, always the latest release).`;
	const snapshot = `${base} (from the snapshot bundled with this server).`;
	if (installedVersion && installedVersion !== data.version) {
		return `${snapshot} This project has ${installedVersion} installed, which differs, so some props or components here may not exist in your version.`;
	}
	if (installedVersion) {
		return `${snapshot} The installed ${installedVersion} ships no reference data of its own, so this may include changes newer than your copy.`;
	}
	return snapshot;
}
