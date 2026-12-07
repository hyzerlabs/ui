/**
 * Registers the tools with the SDK. Shared by the stdio bin and the remote
 * Pages Function. `validate_svelte` is only registered when a validator is
 * injected: the remote omits it, which also keeps the Svelte compiler out of
 * its bundle.
 */
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
// No import attribute: Cloudflare Pages bundles functions with an esbuild
// too old to parse `with { type: 'json' }`. Every consumer bundles this file.
import pkg from '../package.json';
import { versionNote, type DataSource, type McpData } from './data.js';
import {
	checkContrast,
	getReference,
	listComponents,
	searchTool,
	type ToolResult
} from './tools.js';
import type { ValidateResult } from './validate.js';

export type Validator = (
	data: McpData,
	code: string,
	options: { intents?: string[] }
) => ValidateResult;

export const MAX_CODE_LENGTH = 50_000;

/**
 * Caps on the free-text inputs. They sit far above any real call and stop a
 * huge argument from slowing the server, since search time grows with query
 * length.
 */
export const MAX_NAME_LENGTH = 100;
export const MAX_QUERY_LENGTH = 200;
export const MAX_COLOR_LENGTH = 200;
export const MAX_INTENTS = 50;
export const MAX_INTENT_LENGTH = 50;

const capped = (max: number, what: string) =>
	z.string().max(max, `${what} must be ${max} characters or fewer`);

const LOCAL_INSTRUCTIONS = [
	'Reference and checks for the @hyzer-labs/ui Svelte component library.',
	'Prefer library components over hand-rolled markup: call list_components to see what exists.',
	'Look a component up with get_reference before using it.',
	'Run validate_svelte on every Svelte file you write and fix issues until ok is true.',
	'Full conventions: read the hyzer://agents.md resource.'
].join(' ');

const REMOTE_INSTRUCTIONS = [
	'Reference for the @hyzer-labs/ui Svelte component library (latest release).',
	'Prefer library components over hand-rolled markup: call list_components to see what exists.',
	'Look a component up with get_reference before using it.',
	'This server has no validate_svelte. To validate generated Svelte, use the local server (npx -y @hyzer-labs/mcp).',
	'Full conventions: read the hyzer://agents.md resource.'
].join(' ');

const sourceFields = {
	version: z.string(),
	source: z.enum(['project', 'bundled', 'site'])
};

const hit = z.object({ label: z.string(), context: z.string(), url: z.string() });

const issue = z.object({
	rule: z.string(),
	severity: z.enum(['error', 'warning']),
	message: z.string(),
	line: z.number(),
	column: z.number(),
	suggestion: z.string().optional()
});

/** Text for the model plus structured content, both stamped with the data's version and source. */
function finish<T extends object>(src: DataSource, r: ToolResult<T>) {
	if (src.unavailable) {
		return {
			content: [{ type: 'text' as const, text: `Reference data unavailable: ${src.unavailable}` }],
			structuredContent: { version: src.data.version, source: src.source },
			isError: true
		};
	}
	return {
		content: [{ type: 'text' as const, text: `${r.text}\n\n${versionNote(src)}` }],
		structuredContent: { ...r.structured, version: src.data.version, source: src.source },
		...(r.isError ? { isError: true } : {})
	};
}

export function createServer(src: DataSource, options: { validate?: Validator } = {}): McpServer {
	const server = new McpServer(
		{ name: 'hyzer', version: pkg.version },
		{ instructions: options.validate ? LOCAL_INSTRUCTIONS : REMOTE_INSTRUCTIONS }
	);
	const { data } = src;

	server.registerTool(
		'list_components',
		{
			title: 'List components',
			description:
				'Lists every @hyzer-labs/ui component and subpath module, with a one-line description and its import line. Call this first, before writing any UI by hand.',
			inputSchema: z.object({}),
			outputSchema: z.object({
				components: z.array(
					z.object({
						name: z.string(),
						group: z.string(),
						description: z.string(),
						importLine: z.string()
					})
				),
				foundations: z.array(
					z.object({ name: z.string(), description: z.string(), importLine: z.string() })
				),
				...sourceFields
			}),
			annotations: { readOnlyHint: true }
		},
		() => finish(src, listComponents(data))
	);

	server.registerTool(
		'get_reference',
		{
			title: 'Get reference',
			description:
				'Returns the full reference for one component (for example Button) or subpath module (for example motion or @hyzer-labs/ui/input): props with types and defaults, required props, styling hooks and accessibility notes.',
			inputSchema: z.object({
				name: capped(MAX_NAME_LENGTH, 'name')
					.min(1)
					.describe('Component or module name, case-insensitive')
			}),
			outputSchema: z.object({
				name: z.string().optional(),
				kind: z.enum(['component', 'module']).optional(),
				url: z.string().optional(),
				markdown: z.string().optional(),
				hits: z.array(hit).optional(),
				...sourceFields
			}),
			annotations: { readOnlyHint: true }
		},
		({ name }) => finish(src, getReference(data, name))
	);

	server.registerTool(
		'search_docs',
		{
			title: 'Search docs',
			description:
				'Search the documentation for a topic, prop name, CSS custom property or attribute (for example "dark mode" or "--hz-stack-gap"). Returns matching pages with absolute URLs.',
			inputSchema: z.object({
				query: capped(MAX_QUERY_LENGTH, 'query').describe(
					'Words to find: a component, topic, prop name or CSS custom property'
				),
				limit: z
					.number()
					.int()
					.min(1)
					.max(20)
					.optional()
					.describe('Most results to return, 1 to 20. Default 10')
			}),
			outputSchema: z.object({ hits: z.array(hit), ...sourceFields }),
			annotations: { readOnlyHint: true }
		},
		({ query, limit }) => finish(src, searchTool(data, query, limit))
	);

	server.registerTool(
		'check_contrast',
		{
			title: 'Check contrast',
			description:
				'Returns the WCAG contrast ratio and AA/AAA result for a foreground and background color, for normal and large text. Accepts hex, rgb(), hsl(), oklch() and named colors.',
			inputSchema: z.object({
				foreground: capped(MAX_COLOR_LENGTH, 'foreground'),
				background: capped(MAX_COLOR_LENGTH, 'background')
			}),
			outputSchema: z.object({
				ratio: z.number().optional(),
				normal: z.enum(['AAA', 'AA', 'fail']).optional(),
				large: z.enum(['AAA', 'AA', 'fail']).optional(),
				clipped: z.boolean().optional(),
				error: z.string().optional(),
				...sourceFields
			}),
			annotations: { readOnlyHint: true }
		},
		({ foreground, background }) => finish(src, checkContrast(foreground, background))
	);

	const validate = options.validate;
	if (validate) {
		server.registerTool(
			'validate_svelte',
			{
				title: 'Validate Svelte',
				description:
					'Checks Svelte code that uses @hyzer-labs/ui against the library rules: invented props, wrong import subpaths, invalid intents, missing required props, deep imports and palette tokens. Call it on every file you write and fix the issues until ok is true.',
				inputSchema: z.object({
					code: z
						.string()
						.max(MAX_CODE_LENGTH, `code must be ${MAX_CODE_LENGTH} characters or fewer`),
					intents: z
						.array(capped(MAX_INTENT_LENGTH, 'each intent name'))
						.max(MAX_INTENTS, `intents can list at most ${MAX_INTENTS} names`)
						.optional()
						.describe('Custom intent names the project registers, so they count as valid values')
				}),
				outputSchema: z.object({
					ok: z.boolean(),
					issues: z.array(issue),
					...sourceFields
				}),
				annotations: { readOnlyHint: true }
			},
			({ code, intents }) => {
				const result = validate(data, code, { intents });
				const text = result.issues.length
					? result.issues
							.map(
								(i) =>
									`${i.line}:${i.column} ${i.severity} ${i.rule}: ${i.message}${i.suggestion ? ` (${i.suggestion})` : ''}`
							)
							.join('\n')
					: 'No issues.';
				return finish(src, { text, structured: result });
			}
		);
	}

	server.registerResource(
		'agents',
		'hyzer://agents.md',
		{
			title: 'Conventions for coding agents',
			description: 'Conventions for writing code with @hyzer-labs/ui.',
			mimeType: 'text/markdown'
		},
		(uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: data.agentsMd }] })
	);

	return server;
}
