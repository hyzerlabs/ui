/** Header's DocPage inputs. */
import type { ComponentDoc } from './types.js';

export const headerDoc: ComponentDoc = {
	importLine: 'import { Header } from "@hyzer-labs/ui"',
	props: [
		{
			name: 'items',
			required: true,
			type: 'NavItem[]',
			default: '—',
			note: 'Navigation — rendered horizontally in the bar and vertically in the drawer. See Nav.'
		},
		{ name: 'logo', type: 'Snippet', default: '—', note: 'Logo region at the start.' },
		{
			name: 'actions',
			type: 'Snippet',
			default: '—',
			note: 'End of the bar; repeated inside the drawer.'
		},
		{
			name: 'sticky',
			type: 'boolean',
			default: 'false',
			note: 'position: sticky at the top of the nearest scroll container.'
		},
		{ name: 'variant', type: "'default' | 'transparent'", default: "'default'" },
		{
			name: 'bordered',
			type: 'boolean',
			default: 'false',
			note: 'Bottom hairline — composes with any variant.'
		},
		{
			name: 'mobileBreakpoint',
			type: "'sm' | 'md' | 'lg' | 'none' | number",
			default: "'md'",
			note: "Below this width the bar collapses into a hamburger and drawer. The named tiers are CSS-only container queries against the header's own width (640/968/1200px); 'none' never collapses. A px number measures the header at runtime instead, for a width scale you have retuned."
		},
		{
			name: 'ariaLabel',
			type: 'string',
			default: "'Main navigation'",
			note: 'Names the navigation.'
		},
		{
			name: 'open',
			type: 'boolean',
			default: 'false',
			note: 'Bindable. The mobile drawer state — close it on navigation, or drive it externally. Activating a drawer link closes the drawer on its own.'
		},
		{ name: 'menuIcon', type: 'Snippet', default: '—', note: 'Replaces the hamburger icon.' },
		{ name: 'chevronIcon', type: 'Snippet', default: '—', note: 'Forwarded to the Nav.' },
		{
			name: 'navItemClass',
			type: 'string',
			default: '—',
			note: 'Forwarded to both Navs as their itemClass — one class on every rendered nav link, bar and drawer. class stays the root header hook.'
		},
		{ name: 'class', type: 'string', default: '—', note: 'Merged after the hz-header class.' }
	],
	a11yNote:
		'The header is a `banner` landmark. Its bar and drawer each render a `Nav` landmark with distinct accessible names (`ariaLabel` and `ariaLabel (menu)`), so they do not collide.\n\nThe hamburger carries `aria-expanded` and `aria-controls`. The open drawer traps focus. `Escape` closes it and returns focus to the toggle.\n\nAt narrow widths, the drawer keeps every link reachable.',
	a11yLinks: [
		{
			label: 'MDN: <header>',
			href: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/header'
		},
		{
			label: 'MDN: <nav>',
			href: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/nav'
		}
	]
};
