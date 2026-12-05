import { describe, it, expect } from 'vitest';
import { data } from './fixture.js';
import { checkContrast, getReference, listComponents, searchTool } from '../src/tools.js';
import { searchDocs } from '../../src/docs/searchScore';

describe('list_components', () => {
	it('lists components in manifest order, then subpath modules', () => {
		const { structured } = listComponents(data);
		expect(structured.components.map((c) => c.name)).toEqual(data.components.map((c) => c.name));
		expect(structured.foundations.map((f) => f.name)).toContain('@hyzer-labs/ui/motion');
	});
});

describe('get_reference', () => {
	it('round-trips every component name', () => {
		for (const c of data.components) {
			const r = getReference(data, c.name);
			expect(r.isError, c.name).toBeUndefined();
			expect(r.text).toContain(`### ${c.name}`);
		}
	});

	it('matches names case-insensitively, and subpaths to their module', () => {
		expect(getReference(data, 'button').text).toContain('### Button');
		const motion = getReference(data, '@hyzer-labs/ui/motion');
		expect(motion.text).toContain('## @hyzer-labs/ui/motion');
		expect(getReference(data, 'MOTION').isError).toBeUndefined();
	});

	it('marks required props in the props table', () => {
		expect(getReference(data, 'Modal').text).toMatch(/`title`.*Required\./);
	});

	it('answers an unknown name with an error naming the closest search hits', () => {
		const r = getReference(data, 'Buton');
		expect(r.isError).toBe(true);
		expect(r.text).toContain('Button');
	});
});

describe('search_docs', () => {
	it('returns the scorer hits with absolute URLs', () => {
		const expected = searchDocs(data.search, 'color', 10);
		const { structured } = searchTool(data, 'color');
		expect(structured.hits.map((h) => h.label)).toEqual(expected.map((h) => h.label));
		expect(structured.hits[0].url).toMatch(/^https:\/\/design\.hyzer\.sh\//);
	});

	it('returns an empty result, not an error, for an empty query', () => {
		const r = searchTool(data, '');
		expect(r.structured.hits).toEqual([]);
		expect(r.isError).toBeUndefined();
	});
});

describe('check_contrast', () => {
	it('grades black on white as 21, AAA at both sizes', () => {
		expect(checkContrast('#000', '#fff').structured).toEqual({
			ratio: 21,
			normal: 'AAA',
			large: 'AAA',
			clipped: false
		});
	});

	it('grades a mid pair as large-text only', () => {
		const { structured } = checkContrast('#888', '#fff');
		expect(structured).toMatchObject({ normal: 'fail', large: 'AA' });
	});

	it('names the argument it could not parse', () => {
		const r = checkContrast('#fff', 'nonsense');
		expect(r.isError).toBe(true);
		expect(r.text).toContain('background');
	});

	it('flags a wide-gamut color as clipped', () => {
		const r = checkContrast('color(display-p3 0 1 0)', '#000');
		expect(r.structured).toMatchObject({ clipped: true });
		expect(r.text).toContain('sRGB');
	});
});
