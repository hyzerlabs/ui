import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveData } from '../src/resolve.js';
import { versionNote } from '../src/data.js';
import { data } from './fixture.js';

let dir: string;
let bundled: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'hyzer-mcp-'));
	writeFileSync(join(dir, 'package.json'), '{}');
	bundled = join(dir, 'bundled.json');
	writeFileSync(bundled, JSON.stringify({ ...data, version: '9.9.9' }));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function install(root: string, version: string, withData: boolean) {
	const pkg = join(root, 'node_modules/@hyzer-labs/ui');
	mkdirSync(join(pkg, 'dist'), { recursive: true });
	const exports: Record<string, string> = withData
		? { './mcp-data.json': './dist/mcp-data.json' }
		: { '.': './index.js' };
	writeFileSync(
		join(pkg, 'package.json'),
		JSON.stringify({ name: '@hyzer-labs/ui', version, exports })
	);
	if (withData)
		writeFileSync(join(pkg, 'dist/mcp-data.json'), JSON.stringify({ ...data, version }));
}

describe('resolveData', () => {
	it('uses the installed package when it ships data', () => {
		install(dir, '1.2.3', true);
		const r = resolveData(dir, bundled);
		expect(r).toMatchObject({ source: 'project', installedVersion: '1.2.3' });
		expect(r.data.version).toBe('1.2.3');
		expect(versionNote(r)).toBe('Reference for @hyzer-labs/ui 1.2.3 (from the installed package).');
	});

	it('falls back to the bundled snapshot with no install, and no mismatch note', () => {
		const r = resolveData(dir, bundled);
		expect(r).toMatchObject({ source: 'bundled', installedVersion: undefined });
		expect(versionNote(r)).not.toContain('installed');
	});

	it('falls back with a mismatch note when the installed version predates the data file', () => {
		install(dir, '0.8.0', false);
		const r = resolveData(dir, bundled);
		expect(r.source).toBe('bundled');
		expect(versionNote(r)).toContain('9.9.9');
		expect(versionNote(r)).toContain('0.8.0 installed, which differs');
	});

	it('says so when the installed version matches but ships no data', () => {
		install(dir, '9.9.9', false);
		expect(versionNote(resolveData(dir, bundled))).toContain('ships no reference data');
	});

	it('resolves a pnpm layout, where the package is a symlink into .pnpm', () => {
		const store = join(dir, 'node_modules/.pnpm/@hyzer-labs+ui@1.2.3/node_modules');
		install(join(store, '..'), '1.2.3', true);
		mkdirSync(join(dir, 'node_modules/@hyzer-labs'), { recursive: true });
		// symlink the real package dir the way pnpm does
		const real = join(store, '../node_modules/@hyzer-labs/ui');
		return import('node:fs').then(({ symlinkSync }) => {
			symlinkSync(real, join(dir, 'node_modules/@hyzer-labs/ui'), 'dir');
			expect(resolveData(dir, bundled)).toMatchObject({
				source: 'project',
				installedVersion: '1.2.3'
			});
		});
	});

	it('throws when nothing resolves', () => {
		expect(() => resolveData(dir, join(dir, 'missing.json'))).toThrow(/no reference data/);
	});
});
