/** Toggle's DocPage inputs. */
import type { ComponentDoc } from './types.js';

export const toggleDoc: ComponentDoc = {
	importLine: 'import { Toggle } from "@hyzer-labs/ui"',
	props: [
		{ name: 'name', required: true, type: 'string', default: '—', note: 'Form field name.' },
		{
			name: 'label',
			required: true,
			type: 'string',
			default: '—',
			note: 'Always in the DOM; sr-only with hideLabel.'
		},
		{ name: 'checked', type: 'boolean', default: 'false', note: 'Bindable.' },
		{ name: 'value', type: 'string', default: '—', note: 'Submitted value when on.' },
		{ name: 'description', type: 'string', default: '—', note: 'Help text on its own row.' },
		{
			name: 'error',
			type: 'string',
			default: '—',
			note: 'Inline error message; sets the error state.'
		},
		{ name: 'required', type: 'boolean', default: 'false' },
		{ name: 'disabled', type: 'boolean', default: 'false' },
		{ name: 'hideLabel', type: 'boolean', default: 'false' },
		{
			name: 'element',
			type: 'HTMLInputElement',
			default: '—',
			note: 'Bindable. The underlying input element, for focus and keyboard shortcuts.'
		},
		{
			name: 'class',
			type: 'string',
			default: '—',
			note: 'Merged after the hz-field hz-field--toggle classes.'
		}
	],
	a11yNote:
		'Toggle renders an `<input type="checkbox" role="switch">` associated with its label via `id`/`for`. Screen readers announce it as a switch, while the native checked state, keyboard behavior (Space toggles, Enter submits the form), and form participation all come from the platform.\n\n`description` and `error` chain into `aria-describedby`, description first. `required` sets `aria-required`, and an `error` sets `aria-invalid`.',
	a11yLinks: [
		{ label: 'APG Switch pattern', href: 'https://www.w3.org/WAI/ARIA/apg/patterns/switch/' },
		{
			label: 'MDN: switch role',
			href: 'https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/switch_role'
		}
	]
};
