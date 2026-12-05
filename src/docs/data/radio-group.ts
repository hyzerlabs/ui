/** RadioGroup's DocPage inputs. */
import type { ComponentDoc } from './types.js';

export const radioGroupDoc: ComponentDoc = {
	importLine: 'import { RadioGroup } from "@hyzer-labs/ui"',
	props: [
		{
			name: 'name',
			required: true,
			type: 'string',
			default: '—',
			note: 'Shared by every radio in the group.'
		},
		{
			name: 'label',
			required: true,
			type: 'string',
			default: '—',
			note: 'Rendered as the fieldset legend; sr-only with hideLabel.'
		},
		{
			name: 'options',
			required: true,
			type: 'FormOption[]',
			default: '—',
			note: 'See FormOption below.'
		},
		{ name: 'value', type: 'string', default: "''", note: 'Bindable. The selected option value.' },
		{ name: 'orientation', type: "'horizontal' | 'vertical'", default: "'vertical'" },
		{ name: 'description', type: 'string', default: '—', note: 'Help text below the legend.' },
		{
			name: 'error',
			type: 'string',
			default: '—',
			note: 'Inline error message; sets the error state.'
		},
		{ name: 'required', type: 'boolean', default: 'false' },
		{ name: 'disabled', type: 'boolean', default: 'false', note: 'Disables the whole group.' },
		{ name: 'hideLabel', type: 'boolean', default: 'false' },
		{
			name: 'elements',
			type: '(HTMLInputElement | null)[]',
			default: '[]',
			note: 'Bindable. The radio input elements in options order, for focus and keyboard shortcuts. Entries for removed options become null.'
		},
		{
			name: 'class',
			type: 'string',
			default: '—',
			note: 'Merged after the hz-field hz-field--radio-group classes.'
		}
	],
	types: [
		{
			name: 'FormOption',
			props: [
				{ name: 'value', type: 'string', default: '—', note: 'Required.' },
				{ name: 'label', type: 'string', default: '—', note: 'Required.' },
				{ name: 'disabled', type: 'boolean', default: '—', note: 'Disables only this option.' }
			]
		}
	],
	a11yNote:
		'The group is a `<fieldset>` whose `label` renders as the `<legend>`. With `hideLabel`, the legend stays in the DOM as screen-reader-only text. Each radio has its own label.\n\nThe options sit in an inner `role="radiogroup"` container that carries `aria-describedby` (description first, then error), `aria-invalid` on error, and `aria-required` when required.\n\nArrow-key movement between radios is native browser behavior.',
	a11yLinks: [
		{ label: 'APG Radio Group pattern', href: 'https://www.w3.org/WAI/ARIA/apg/patterns/radio/' },
		{
			label: 'MDN: <input type="radio">',
			href: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/radio'
		}
	]
};
