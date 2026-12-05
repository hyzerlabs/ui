import { describe, it, expect, vi } from 'vitest';
import { mcpEdit, hasJsonComments, MCP_CLIENTS } from '../src/index.js';

const ENTRY = { command: 'npx', args: ['-y', '@hyzer-labs/mcp'] };

describe('mcpEdit', () => {
	it.each([
		['claude-code', '.mcp.json', 'mcpServers', ENTRY],
		['cursor', '.cursor/mcp.json', 'mcpServers', ENTRY],
		['vscode', '.vscode/mcp.json', 'servers', { type: 'stdio', ...ENTRY }]
	])('%s writes %s under %s', (client, file, key, entry) => {
		expect(MCP_CLIENTS[client].file).toBe(file);
		expect(JSON.parse(mcpEdit(client)(''))).toEqual({ [key]: { hyzer: entry } });
	});

	it('adds hyzer beside other servers without touching them', () => {
		const existing = JSON.stringify({ mcpServers: { other: { command: 'x' } }, extra: 1 });
		expect(JSON.parse(mcpEdit('claude-code')(existing))).toEqual({
			mcpServers: { other: { command: 'x' }, hyzer: ENTRY },
			extra: 1
		});
	});

	it('leaves an existing hyzer entry unchanged', () => {
		const existing = JSON.stringify({ mcpServers: { hyzer: { command: 'node', args: ['mine.js'] } } });
		expect(JSON.parse(mcpEdit('claude-code')(existing))).toEqual({
			mcpServers: { hyzer: { command: 'node', args: ['mine.js'] } }
		});
	});

	it('leaves a malformed file as it is and names it in a warning', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(mcpEdit('vscode')('{ nope')).toBe('{ nope');
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('.vscode/mcp.json'));
		warn.mockRestore();
	});

	it('leaves a file with comments unchanged and names it in a warning', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const jsonc = '{\n\t// my servers\n\t"servers": {}\n}';
		expect(mcpEdit('vscode')(jsonc)).toBe(jsonc);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('.vscode/mcp.json'));
		warn.mockRestore();
	});

	it('does not mistake slashes inside strings for comments', () => {
		expect(hasJsonComments('{"url": "https://x.dev/a//b", "re": "/* no */"}')).toBe(false);
		expect(hasJsonComments('{"a": 1} /* tail */')).toBe(true);
	});
});
