import { readFileSync } from 'node:fs';
import { buildMcpData } from '../../docs/mcpData';
import { readExportMap } from '../../docs/exportMap.node';

export const prerender = true;

const sources = import.meta.glob('/src/routes/docs/**/+page.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

export function GET(): Response {
	const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
	return new Response(
		JSON.stringify(buildMcpData(sources, version, readExportMap(process.cwd()))),
		{
			headers: { 'content-type': 'application/json' }
		}
	);
}
