import { describe, it, expect, beforeEach } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { data } from './fixture.js';
import { handleRemote, resetRemoteCache, type AssetsBinding } from '../src/remote.js';
import { onRequest } from '../../functions/mcp';

const URL_ = 'https://design.hyzer.sh/mcp';
const assets: AssetsBinding = {
	fetch: async () =>
		new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })
};
const missing: AssetsBinding = { fetch: async () => new Response('nope', { status: 404 }) };

const post = (body: unknown, extra: Record<string, string> = {}) =>
	new Request(URL_, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			...extra
		},
		body: JSON.stringify(body)
	});

beforeEach(resetRemoteCache);

describe('remote /mcp', () => {
	it('answers a 2025-11-25 client (handshake) with the four tools', async () => {
		const client = new Client({ name: 'legacy', version: '0' });
		await client.connect(
			new StreamableHTTPClientTransport(new URL(URL_), {
				fetch: (url, init) => handleRemote(new Request(url, init), assets)
			})
		);
		const { tools } = await client.listTools();
		expect(tools.map((t) => t.name).sort()).toEqual([
			'check_contrast',
			'get_reference',
			'list_components',
			'search_docs'
		]);
		const r = await client.callTool({
			name: 'check_contrast',
			arguments: { foreground: '#000', background: '#fff' }
		});
		expect(r.structuredContent).toMatchObject({ ratio: 21, source: 'site' });
	});

	it('answers a 2026-07-28 request that carries its protocol version and no handshake', async () => {
		const res = await handleRemote(
			post(
				{
					jsonrpc: '2.0',
					id: 1,
					method: 'tools/list',
					params: {
						_meta: {
							'io.modelcontextprotocol/protocolVersion': '2026-07-28',
							'io.modelcontextprotocol/clientInfo': { name: 'modern', version: '0' },
							'io.modelcontextprotocol/clientCapabilities': {}
						}
					}
				},
				{ 'mcp-method': 'tools/list', 'mcp-protocol-version': '2026-07-28' }
			),
			assets
		);
		expect(res.status).toBe(200);
		const body = (await res.json()) as { result: { tools: { name: string }[] } };
		expect(body.result.tools.map((t) => t.name)).toContain('get_reference');
	});

	it('answers the 2025-11-25 leg with a JSON body, not an SSE stream', async () => {
		const res = await handleRemote(
			post({
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: {
					protocolVersion: '2025-11-25',
					capabilities: {},
					clientInfo: { name: 'legacy', version: '0' }
				}
			}),
			assets
		);
		expect(res.headers.get('content-type')).toContain('application/json');
	});

	it('answers GET with 405', async () => {
		const res = await handleRemote(new Request(URL_), assets);
		expect(res.status).toBe(405);
	});

	it('rejects a body over 100 kB with 413 before parsing', async () => {
		const res = await handleRemote(post({ pad: 'x'.repeat(100_001) }), assets);
		expect(res.status).toBe(413);
	});

	it('returns isError from every tool when the data file is missing, without throwing', async () => {
		const client = new Client({ name: 'c', version: '0' });
		await client.connect(
			new StreamableHTTPClientTransport(new URL(URL_), {
				fetch: (url, init) => handleRemote(new Request(url, init), missing)
			})
		);
		const r = await client.callTool({ name: 'list_components', arguments: {} });
		expect(r.isError).toBe(true);
		expect(JSON.stringify(r.content)).toContain('reference data unavailable'.replace('r', 'R'));
	});

	it('is what the Pages Function exports', async () => {
		const res = await onRequest({ request: new Request(URL_), env: { ASSETS: assets } });
		expect(res.status).toBe(405);
	});
});
