import { describe, it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { data } from './fixture.js';
import {
	createServer,
	MAX_CODE_LENGTH,
	MAX_COLOR_LENGTH,
	MAX_INTENTS,
	MAX_INTENT_LENGTH,
	MAX_NAME_LENGTH,
	MAX_QUERY_LENGTH
} from '../src/server.js';
import { validateSvelte } from '../src/validate.js';

async function connect(validate: boolean) {
	const server = createServer(
		{ data, source: 'project' },
		validate ? { validate: validateSvelte } : {}
	);
	const [a, b] = InMemoryTransport.createLinkedPair();
	await server.connect(b);
	const client = new Client({ name: 'test', version: '0' });
	await client.connect(a);
	return client;
}

const calls: Record<string, Record<string, unknown>> = {
	list_components: {},
	get_reference: { name: 'Button' },
	search_docs: { query: 'color', limit: 3 },
	check_contrast: { foreground: '#000', background: '#fff' },
	validate_svelte: { code: '<Button>a</Button>' }
};

describe('local server', () => {
	it('lists exactly five tools, each with input and output schemas', async () => {
		const { tools } = await (await connect(true)).listTools();
		expect(tools.map((t) => t.name).sort()).toEqual(Object.keys(calls).sort());
		for (const t of tools) {
			expect(t.inputSchema, t.name).toBeDefined();
			expect(t.outputSchema, t.name).toBeDefined();
		}
	});

	it('returns structured content with the version and source, and a closing note line', async () => {
		const client = await connect(true);
		for (const [name, args] of Object.entries(calls)) {
			const r = await client.callTool({ name, arguments: args });
			expect(r.structuredContent, name).toMatchObject({ version: data.version, source: 'project' });
			const text = (r.content as { text: string }[])[0].text;
			expect(text.split('\n').pop()).toMatch(
				/^Reference for @hyzer-labs\/ui .* \(from the installed package\)\.$/
			);
		}
	});

	it('structured content validates against each outputSchema', async () => {
		const client = await connect(true);
		const { tools } = await client.listTools();
		for (const t of tools) {
			const r = await client.callTool({ name: t.name, arguments: calls[t.name] });
			const schema = z.fromJSONSchema(t.outputSchema as Parameters<typeof z.fromJSONSchema>[0]);
			expect(schema.safeParse(r.structuredContent).success, t.name).toBe(true);
		}
	});

	it('serves the agents file as a resource', async () => {
		const client = await connect(true);
		const r = await client.readResource({ uri: 'hyzer://agents.md' });
		expect(r.contents[0]).toMatchObject({ text: data.agentsMd, mimeType: 'text/markdown' });
	});

	it('keeps instructions to 600 characters', async () => {
		for (const validate of [true, false]) {
			expect((await connect(validate)).getInstructions()!.length).toBeLessThanOrEqual(600);
		}
	});

	it('rejects code over the limit, naming it', async () => {
		const client = await connect(true);
		const r = await client.callTool({
			name: 'validate_svelte',
			arguments: { code: 'x'.repeat(MAX_CODE_LENGTH + 1) }
		});
		expect(r.isError).toBe(true);
		expect(JSON.stringify(r.content)).toContain(String(MAX_CODE_LENGTH));
	});

	it.each([
		['get_reference', { name: 'x'.repeat(MAX_NAME_LENGTH + 1) }, MAX_NAME_LENGTH],
		['search_docs', { query: 'a '.repeat(MAX_QUERY_LENGTH) }, MAX_QUERY_LENGTH],
		[
			'check_contrast',
			{ foreground: '#000', background: ' '.repeat(MAX_COLOR_LENGTH + 1) },
			MAX_COLOR_LENGTH
		],
		[
			'validate_svelte',
			{ code: '', intents: Array.from({ length: MAX_INTENTS + 1 }, (_, i) => `i${i}`) },
			MAX_INTENTS
		],
		[
			'validate_svelte',
			{ code: '', intents: ['x'.repeat(MAX_INTENT_LENGTH + 1)] },
			MAX_INTENT_LENGTH
		]
	])('rejects an oversized %s argument and names the limit', async (name, args, max) => {
		const r = await (await connect(true)).callTool({ name, arguments: args });
		expect(r.isError).toBe(true);
		expect(JSON.stringify(r.content)).toContain(String(max));
	});

	it('ignores query words after the 20th', async () => {
		const client = await connect(true);
		// Every word must match. If search used the 21st word, which matches
		// nothing, the results would be empty.
		const query = [...Array(20).fill('button'), 'zzzznope'].join(' ');
		const r = await client.callTool({ name: 'search_docs', arguments: { query } });
		expect((r.structuredContent as { hits: unknown[] }).hits.length).toBeGreaterThan(0);
	});
});

describe('remote tool set', () => {
	it('has no validate_svelte', async () => {
		const { tools } = await (await connect(false)).listTools();
		expect(tools.map((t) => t.name).sort()).toEqual([
			'check_contrast',
			'get_reference',
			'list_components',
			'search_docs'
		]);
	});
});
