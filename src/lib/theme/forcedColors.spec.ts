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
