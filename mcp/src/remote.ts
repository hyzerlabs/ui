/**
 * The remote server's request handler: stateless Streamable HTTP, JSON
 * responses only, answering both 2025-11-25 clients (handshake) and
 * 2026-07-28 clients (per-request `_meta`). `functions/mcp.ts` is a thin
 * wrapper that supplies the Pages `ASSETS` binding.
 *
 * Request bodies are never logged.
 */
import {
	createMcpHandler,
	isLegacyRequest,
	WebStandardStreamableHTTPServerTransport,
	type McpHttpHandler
} from '@modelcontextprotocol/server';
import type { DataSource, McpData } from './data.js';
import { createServer } from './server.js';

export const MAX_BODY_BYTES = 100_000;

export interface AssetsBinding {
	fetch(input: string | Request): Promise<Response>;
}

interface Loaded {
	src: DataSource;
	/** The 2026-07-28 leg, built once per isolate rather than per request. */
	modern: McpHttpHandler;
}

let cached: Promise<Loaded> | undefined;

/** Parsed and wired once per isolate; a failed load is not cached, so a later request can retry. */
function load(assets: AssetsBinding, origin: string): Promise<Loaded> {
	cached ??= assets
		.fetch(new Request(`${origin}/mcp-data.json`))
		.then(async (r) => {
			if (!r.ok) throw new Error(`/mcp-data.json answered ${r.status}`);
			const src: DataSource = { data: (await r.json()) as McpData, source: 'site' };
			return {
				src,
				modern: createMcpHandler(() => createServer(src), {
					legacy: 'reject',
					responseMode: 'json',
					maxRequestBodySize: MAX_BODY_BYTES
				})
			};
		})
		.catch((e) => {
			cached = undefined;
			throw e;
		});
	return cached;
}

/** Test hook: forget the per-isolate cache. */
export function resetRemoteCache(): void {
	cached = undefined;
}

const EMPTY: McpData = {
	version: 'unknown',
	site: 'https://design.hyzer.sh',
	components: [],
	foundations: [],
	modules: [],
	search: [],
	agentsMd: '',
	exports: {},
	intents: []
};

/**
 * The 2025-11-25 leg, stateless, answering with a JSON body. The SDK's own
 * stateless fallback streams its answer as SSE, so this leg is wired by hand.
 */
async function serveLegacy(request: Request, src: DataSource): Promise<Response> {
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});
	await createServer(src).connect(transport);
	return transport.handleRequest(request);
}

export async function handleRemote(request: Request, assets: AssetsBinding): Promise<Response> {
	if (request.method !== 'POST') {
		return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST' } });
	}
	if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
		return new Response('Payload Too Large', { status: 413 });
	}

	// Chunked bodies carry no Content-Length, so read once and check the real size.
	const body = await request.text();
	if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
		return new Response('Payload Too Large', { status: 413 });
	}
	request = new Request(request, { body });

	let loaded: Loaded;
	try {
		loaded = await load(assets, new URL(request.url).origin);
	} catch (e) {
		const src: DataSource = {
			data: EMPTY,
			source: 'site',
			unavailable: `could not load /mcp-data.json (${(e as Error).message}).`
		};
		return serveLegacy(request, src);
	}
	return (await isLegacyRequest(request))
		? serveLegacy(request, loaded.src)
		: loaded.modern.fetch(request);
}
