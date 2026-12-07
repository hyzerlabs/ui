/** `@hyzer-labs/ui/utils` records. */
import type { FoundationEntry, FoundationModule } from '../types.js';

const contrast = '/docs/foundation/contrast';
const utilities = '/docs/foundation/utilities';

const color = (name: string) => ({
	name,
	type: 'string',
	default: '—',
	note: 'Any static, opaque CSS color: hex, named, hsl(), oklch() and so on.'
});

const fn = (e: Omit<FoundationEntry, 'kind' | 'route'>, route = contrast): FoundationEntry => ({
	kind: 'function',
	route,
	...e
});

const THROWS = ' Throws a TypeError for var(), currentColor or anything translucent.';

export const utilsModule: FoundationModule = {
	subpath: '@hyzer-labs/ui/utils',
	summary:
		'WCAG contrast math over CSS colors, a CSS color parser, and small helpers for class names, ids and Nav children. All are pure and safe to import on the server.',
	entries: [
		fn({
			name: 'hexToRgb',
			signature: 'hexToRgb(hex: string): Rgb',
			summary:
				'Parses #rgb or #rrggbb into 0 to 255 channels. Hex only. Use parseColor for other CSS color syntaxes.',
			params: [{ name: 'hex', type: 'string', default: '—' }],
			types: [
				{
					name: 'Rgb',
					props: [
						{ name: 'r', type: 'number', default: '—', note: '0 to 255.' },
						{ name: 'g', type: 'number', default: '—', note: '0 to 255.' },
						{ name: 'b', type: 'number', default: '—', note: '0 to 255.' }
					]
				}
			]
		}),
		fn({
			name: 'rgbToHex',
			signature: 'rgbToHex(rgb: Rgb): string',
			summary: 'Formats 0 to 255 channels as a #rrggbb string.',
			params: [
				{ name: 'rgb', type: 'Rgb', default: '—', note: 'An object with r, g and b channels.' }
			]
		}),
		fn({
			name: 'mixSrgb',
			signature: 'mixSrgb(a: string, b: string, weightOfA: number): string',
			summary:
				'Mixes two colors the way color-mix(in srgb, a p%, b) does, and returns a #rrggbb hex. Use it to resolve a tinted surface to a concrete color before grading it.' +
				THROWS,
			params: [
				color('a'),
				color('b'),
				{ name: 'weightOfA', type: 'number', default: '—', note: 'Share of a in the mix, 0 to 1.' }
			]
		}),
		fn({
			name: 'relativeLuminance',
			signature: 'relativeLuminance(color: string): number',
			summary: 'The WCAG relative luminance of a color, from 0 (black) to 1 (white).' + THROWS,
			params: [color('color')]
		}),
		fn({
			name: 'contrastRatio',
			signature: 'contrastRatio(a: string, b: string): number',
			summary:
				'The WCAG contrast ratio between two colors, from 1 to 21. The order of the colors does not matter.' +
				THROWS,
			params: [color('a'), color('b')]
		}),
		fn({
			name: 'gradeContrast',
			signature: 'gradeContrast(fg: string, bg: string): ContrastGrade',
			summary:
				'Returns the contrast ratio together with a pass or fail for each WCAG bar, for normal and large text.' +
				THROWS,
			params: [color('fg'), color('bg')],
			types: [
				{
					name: 'ContrastGrade',
					props: [
						{ name: 'ratio', type: 'number', default: '—' },
						{
							name: 'aaNormal',
							type: 'boolean',
							default: '—',
							note: 'Normal text, at least 4.5. This is also the Section 508 requirement.'
						},
						{ name: 'aaaNormal', type: 'boolean', default: '—', note: 'Normal text, at least 7.' },
						{
							name: 'aaLarge',
							type: 'boolean',
							default: '—',
							note: 'Large text (24px or more, or 18.66px or more bold), at least 3.'
						},
						{ name: 'aaaLarge', type: 'boolean', default: '—', note: 'Large text, at least 4.5.' }
					]
				}
			]
		}),
		fn({
			name: 'bestLevel',
			signature: "bestLevel(ratio: number): 'AAA' | 'AA' | 'AA Large' | 'Fail'",
			summary:
				"The best level a ratio reaches for normal text. 'AA Large' means it passes for large text only.",
			params: [
				{
					name: 'ratio',
					type: 'number',
					default: '—',
					note: 'A contrast ratio, for example from contrastRatio.'
				}
			]
		}),
		fn({
			name: 'bestLevelLarge',
			signature: "bestLevelLarge(ratio: number): 'AAA' | 'AA' | 'Fail'",
			summary:
				'The best level a ratio reaches for large text (24px or more, or 18.66px or more bold).',
			params: [
				{
					name: 'ratio',
					type: 'number',
					default: '—',
					note: 'A contrast ratio, for example from contrastRatio.'
				}
			]
		}),
		fn({
			name: 'parseColor',
			signature: 'parseColor(value: string): ParsedColor | null',
			summary:
				'Parses any static CSS color to sRGB channels, or returns null when it cannot be resolved on its own, such as var(), currentColor, inherit, color-mix() or any translucent color. Colors outside sRGB are clipped per channel and marked clipped.',
			params: [{ name: 'value', type: 'string', default: '—' }],
			types: [
				{
					name: 'ParsedColor',
					props: [
						{ name: 'r', type: 'number', default: '—', note: '0 to 255.' },
						{ name: 'g', type: 'number', default: '—', note: '0 to 255.' },
						{ name: 'b', type: 'number', default: '—', note: '0 to 255.' },
						{
							name: 'clipped',
							type: 'true',
							default: '—',
							note: 'Present only when the color did not fit in sRGB and was clipped.'
						}
					]
				}
			]
		}),
		fn(
			{
				name: 'isNavHeading',
				signature: 'isNavHeading(child: NavChild): child is NavHeading',
				summary:
					'Narrows a Nav children entry to the group-label kind. Use it to keep only real links, for example children.filter((c) => !isNavHeading(c)).',
				params: [
					{
						name: 'child',
						type: 'NavChild',
						default: '—',
						note: 'One entry from a Nav item children list.'
					}
				]
			},
			utilities
		),
		fn(
			{
				name: 'cx',
				signature: 'cx(...classes: (string | undefined | null | false)[]): string',
				summary:
					"Joins class names with spaces and drops falsy values. cx('hz-button', isActive && 'is-active', undefined) gives 'hz-button is-active'.",
				params: [
					{ name: '...classes', type: 'Array<undefined | string | false | null>', default: '—' }
				]
			},
			utilities
		),
		fn(
			{
				name: 'uid',
				signature: 'uid(prefix?: string): string',
				summary:
					"Returns a unique id such as 'hz-1', then 'hz-2'. It counts up from a module-level counter, so ids are predictable in tests but can differ between server and client. For an id that must match after hydration, use Svelte's $props.id().",
				params: [{ name: 'prefix', type: 'string', default: "'hz'" }]
			},
			utilities
		)
	]
};
