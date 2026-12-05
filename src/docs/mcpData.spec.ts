/**
 * Holds the MCP data file against the registries it is built from, and
 * keeps it small, clean and pure.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildMcpData } from './mcpData';
import { readExportMap } from './exportMap.node';
import { buildLlmsFullJson } from './llms';
import { searchDocs, buildSearchIndex } from './searchIndex';
import { isSection, isGrouped, manifest } from './manifest';
import { foundationModules } from './data/foundation/index.js';

const sources = import.meta.glob('/src/routes/docs/**/+page.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const data = buildMcpData(sources, pkg.version, readExportMap(process.cwd()));

describe('mcp-data — contents (specs/73 R10)', () => {
	it('holds every manifest component', () => {
		const section = manifest.find((e) => isSection(e) && e.label === 'Components');
		if (!section || !isSection(section) || !isGrouped(section)) throw new Error('no Components');
		const labels = section.groups.flatMap((g) => g.pages.map((p) => p.label));
		expect(data.components.map((c) => c.name)).toEqual(labels);
	});

	it('holds every foundation module', () => {
		const modules = new Set(data.foundations.map((f) => f.module));
		expect([...modules]).toEqual(foundationModules.map((m) => m.subpath));
		expect(data.foundations).toEqual(buildLlmsFullJson().foundation);
	});

	it('holds every search record', () => {
		expect(data.search).toEqual(buildSearchIndex(sources));
		expect(searchDocs(data.search, 'color').length).toBeGreaterThan(0);
	});

	it('version equals package.json', () => {
		expect(data.version).toBe(pkg.version);
	});

	it('every root export is a component or a documented re-export', () => {
		// Tooltip is exported as the `tooltip` attachment.
		const root = new Set(data.exports['.'].map((n) => n.toLowerCase()));
		const missing = data.components.filter(
			(c) => c.name !== 'Icons' && !root.has(c.name.toLowerCase())
		);
		expect(missing.map((c) => c.name)).toEqual([]);
	});

	it('export map covers every package export key', () => {
		const keys = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).exports);
		expect(Object.keys(data.exports)).toEqual(keys);
		expect(data.exports['./types']).toContain('Intent');
	});

	it('lists the built-in intents', () => {
		expect(data.intents).toEqual([
			'neutral',
			'primary',
			'secondary',
			'danger',
			'warning',
			'success',
			'info'
		]);
	});
});

describe('mcp-data — guards (specs/73 R10)', () => {
	const json = JSON.stringify(data);

	it('stays under 600 kB', () => {
		expect(json.length).toBeLessThan(600_000);
	});

	it('mentions no private projects', () => {
		expect(json).not.toMatch(/\b(rust|godot)\b/i);
	});

	it('mcpData.ts is pure', () => {
		const src = readFileSync('src/docs/mcpData.ts', 'utf8');
		const violations: string[] = [];
		for (const bad of [
			/from ['"]node:/,
			/from ['"]fs/,
			/\$app\//,
			/@sveltejs\/kit/,
			/import\.meta\.glob/
		]) {
			if (bad.test(src.replace(/\/\*[\s\S]*?\*\//g, ''))) violations.push(String(bad));
		}
		expect(violations).toEqual([]);
	});
});
