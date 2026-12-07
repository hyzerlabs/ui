/**
 * Forced-colors focus pin. Windows high contrast mode drops box-shadow and
 * background tints, so a focus style built only from those disappears. Each
 * such style also sets a transparent outline, which forced-colors mode paints
 * in a system color. These tests pin the field wrappers, dropdown items and
 * combobox options, which have no visible outline of their own.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const THEME = join(process.cwd(), 'src/lib/theme/components');

/** The declaration block of the first rule whose selector contains `selector`, comments stripped. */
function ruleBody(file: string, selector: string): string {
	const css = readFileSync(join(THEME, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
	const at = css.indexOf(selector);
	expect(at, `${selector} in ${file}`).toBeGreaterThan(-1);
	const open = css.indexOf('{', at);
	return css.slice(open + 1, css.indexOf('}', open));
}

describe('focus stays visible in forced-colors mode', () => {
	it('field wrappers (text input, combobox, file upload) carry a transparent outline on focus', () => {
		expect(ruleBody('field.css', '.hz-file-dropzone:where(:focus-within)')).toMatch(
			/outline:\s*2px solid transparent/
		);
	});

	it('dropdown items carry a transparent outline on keyboard focus', () => {
		expect(ruleBody('dropdown.css', '.hz-dropdown-item:where(:focus-visible)')).toMatch(
			/outline:\s*2px solid transparent/
		);
		// Same specificity as the tint rule that sets `outline: none`, so it must come after it.
		const css = readFileSync(join(THEME, 'dropdown.css'), 'utf8');
		expect(css.indexOf('.hz-dropdown-item:where(:focus-visible)')).toBeGreaterThan(
			css.indexOf('.hz-dropdown-item:where(:hover, :focus, :focus-visible)')
		);
	});

	it('the active combobox option carries a transparent outline', () => {
		expect(ruleBody('combobox.css', '.hz-combobox-option[data-active]')).toMatch(
			/outline:\s*2px solid transparent/
		);
	});
});

/** Every `@media (forced-colors: active)` block in the file, joined, comments stripped. */
function forcedColorsBlock(file: string): string {
	const css = readFileSync(join(THEME, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
	const blocks: string[] = [];
	let at = css.indexOf('@media (forced-colors: active)');
	expect(at, `forced-colors block in ${file}`).toBeGreaterThan(-1);
	while (at !== -1) {
		let depth = 0;
		let i = css.indexOf('{', at);
		for (; i < css.length; i++) {
			if (css[i] === '{') depth++;
			else if (css[i] === '}' && --depth === 0) break;
		}
		blocks.push(css.slice(at, i + 1));
		at = css.indexOf('@media (forced-colors: active)', i);
	}
	return blocks.join('\n');
}

describe('current and selected states stay visible in forced-colors mode', () => {
	// Color, background and box-shadow are overridden there; an underline or a
	// border is not, so each state adds one inside a forced-colors block.
	it.each([
		['tabs.css', ".hz-tabs-trigger:where([data-state='active'])", 'text-decoration: underline'],
		['toc.css', ".hz-toc-link[aria-current='location']", 'text-decoration: underline'],
		[
			'link.css',
			".hz-link:where([data-variant='nav'][aria-current])",
			'text-decoration: underline'
		],
		[
			'pagination.css',
			'.hz-pagination :where(.hz-pagination-page[aria-current])',
			'text-decoration: underline'
		],
		['carousel.css', '.hz-carousel :where(.hz-carousel-dot)', 'border: 1px solid'],
		['carousel.css', '.hz-carousel :where(.hz-carousel-dot[data-active])', 'border-width:'],
		['field.css', '.hz-field--slider input.hz-slider::-webkit-slider-thumb', 'border: calc('],
		['field.css', '.hz-field--slider input.hz-slider::-moz-range-thumb', 'border: calc('],
		['field.css', '.hz-field--slider-range .hz-slider-track::after', 'border: calc('],
		['field.css', '.hz-field--slider .hz-slider-tick', 'border: 1px solid'],
		['field.css', '.hz-field--toggle input.hz-toggle', 'border: 1px solid'],
		['field.css', '.hz-field--toggle input.hz-toggle::before', 'border: calc('],
		[
			'../examples/terminal/components/toggle.css',
			'.hz-theme-terminal .hz-field--toggle input.hz-toggle::before',
			'border: calc('
		],
		[
			'../examples/terminal/components/button.css',
			'.hz-theme-terminal .hz-pagination-page[aria-current]',
			'text-decoration: underline'
		]
	])('%s: %s', (file, selector, declaration) => {
		const block = forcedColorsBlock(file);
		const at = block.indexOf(selector + ' {');
		expect(at, selector).toBeGreaterThan(-1);
		expect(block.slice(at, block.indexOf('}', at))).toContain(declaration);
	});
});
