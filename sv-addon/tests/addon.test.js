import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import addon from '../src/index.js';
import { setupTest } from './setup/suite.js';

const { test, testCases } = setupTest(
	{ addon },
	{
		kinds: [
			{ type: 'default', options: { [addon.id]: { config: true, utilities: false, reset: true } } },
			{
				type: 'no-config-with-utilities',
				options: { [addon.id]: { config: false, utilities: true, reset: false } }
			},
			{
				type: 'mcp-all-clients',
				options: {
					[addon.id]: {
						config: false,
						utilities: true,
						reset: false,
						mcp: ['claude-code', 'cursor', 'vscode']
					}
				}
			}
		],
		filter: (testCase) => testCase.variant.includes('kit'),
		browser: false
	}
);

test.concurrent.for(testCases)('@hyzer-labs/sv $kind.type $variant', async (testCase, { ...ctx }) => {
	const cwd = ctx.cwd(testCase);
	const read = (p) => fs.readFileSync(path.resolve(cwd, p), 'utf8');
	const withConfig = testCase.kind.type === 'default';

	// The mcp option is opt-in: only the kind that selects clients writes their files.
	const withMcp = testCase.kind.type === 'mcp-all-clients';
	for (const file of ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json']) {
		expect(fs.existsSync(path.resolve(cwd, file)), file).toBe(withMcp);
	}
	if (withMcp) {
		expect(JSON.parse(read('.mcp.json')).mcpServers.hyzer.command).toBe('npx');
		expect(JSON.parse(read('.vscode/mcp.json')).servers.hyzer.type).toBe('stdio');
	}

	const pkg = JSON.parse(read('package.json'));
	expect(pkg.dependencies['@hyzer-labs/ui']).toBeDefined();
	if (withConfig) {
		// config: true — the check script gains the config's own CI gate
		expect(pkg.scripts.check).toContain('hyzer generate --check');
	} else {
		expect(pkg.scripts.check ?? '').not.toContain('hyzer generate');
	}

	const stylesheetPath = fs.existsSync(path.resolve(cwd, 'src/app.css'))
		? 'src/app.css'
		: 'src/routes/layout.css';
	const stylesheet = read(stylesheetPath);
	const tokensAt = stylesheet.indexOf(`@import '@hyzer-labs/ui/tokens.css'`);
	const themeAt = stylesheet.indexOf(`@import '@hyzer-labs/ui/theme'`);
	expect(tokensAt).toBeGreaterThanOrEqual(0);
	expect(themeAt).toBeGreaterThan(tokensAt);
	if (withConfig) {
		// reset: true — imported before everything else
		const resetAt = stylesheet.indexOf(`@import '@hyzer-labs/ui/reset.css'`);
		expect(resetAt).toBeGreaterThanOrEqual(0);
		expect(tokensAt).toBeGreaterThan(resetAt);
		expect(stylesheet).not.toContain('utilities.css');
	} else {
		expect(stylesheet).not.toContain('reset.css');
		expect(stylesheet.indexOf(`@import '@hyzer-labs/ui/utilities.css'`)).toBeGreaterThan(themeAt);
	}

	const layout = read('src/routes/+layout.svelte');
	expect(layout).toContain(stylesheetPath === 'src/app.css' ? '../app.css' : './layout.css');

	if (withConfig) {
		const config = read('hyzer.config.ts');
		expect(config).toContain('defineConfig({');
		expect(config).toContain('// Docs: https://design.hyzer.sh/docs/foundation/config');
	} else {
		expect(fs.existsSync(path.resolve(cwd, 'hyzer.config.ts'))).toBe(false);
	}
});
