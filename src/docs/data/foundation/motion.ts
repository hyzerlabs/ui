/** `@hyzer-labs/ui/motion` records. */
import type { FoundationEntry, FoundationModule } from '../types.js';
import type { PropRow } from '../../PropsTable.svelte';

const route = '/docs/foundation/motion';

const ESSENTIAL: PropRow = {
	name: 'essential',
	type: 'boolean',
	default: 'false',
	note: 'Keeps the full duration under reduced motion. Use it only when the movement carries meaning.'
};

const NODE: PropRow = { name: 'node', type: 'Element', default: '—', note: 'Supplied by Svelte.' };

const transition = (
	name: string,
	paramsType: string,
	summary: string,
	defaults: { duration: string; easing: string }
): FoundationEntry => ({
	name,
	kind: 'transition',
	route,
	signature: `${name}(node: Element, params?: ${paramsType}): TransitionConfig`,
	summary,
	params: [NODE, { name: 'params', type: paramsType, default: '{}' }],
	types: [
		{
			name: paramsType,
			props: [
				{
					name: '…Svelte params',
					type: `svelte/transition ${name} params`,
					default: '—',
					note: `Every option of svelte/transition's ${name} works unchanged.`
				},
				{
					name: 'duration',
					type: 'number',
					default: defaults.duration,
					note: 'In milliseconds. Collapses to 0 under reduced motion unless essential is set.'
				},
				{ name: 'easing', type: '(t: number) => number', default: defaults.easing },
				ESSENTIAL
			]
		}
	]
});

const evaluator = (name: string, curve: string): FoundationEntry => ({
	name,
	kind: 'function',
	route,
	signature: `${name}(t: number): number`,
	summary: `The ${curve} easing as a JS function. Pass it wherever Svelte takes an easing function, such as a transition param or a Tween.`
});

const revealOptionRows: PropRow[] = [
	{
		name: 'effect',
		type: "'fade' | 'fly' | 'slide' | 'scale'",
		default: "'fly'",
		note: 'The entrance style.'
	},
	{
		name: 'x',
		type: 'number',
		default: '0',
		note: 'fly only. Horizontal offset in px the element travels in from.'
	},
	{
		name: 'y',
		type: 'number',
		default: '16',
		note: 'fly only. Vertical offset in px the element travels in from.'
	},
	{
		name: 'axis',
		type: "'x' | 'y'",
		default: "'y'",
		note: 'slide only. The wipe opens from the center line of this axis toward both edges.'
	},
	{ name: 'start', type: 'number', default: '0', note: 'scale only. The starting scale.' },
	{
		name: 'duration',
		type: 'number',
		default: 'durations.base',
		note: 'Entrance duration in milliseconds.'
	},
	{ name: 'easing', type: 'string', default: 'easingCss.out', note: 'A CSS easing string.' },
	{
		name: 'delay',
		type: 'number',
		default: '0',
		note: 'Delay in milliseconds before the entrance starts.'
	},
	{
		name: 'threshold',
		type: 'number | number[]',
		default: '—',
		note: 'Passed to the IntersectionObserver.'
	},
	{ name: 'rootMargin', type: 'string', default: '—', note: 'Passed to the IntersectionObserver.' },
	{
		name: 'once',
		type: 'boolean',
		default: 'true',
		note: 'Play once and stop watching. Set false to replay every time the element re-enters.'
	},
	{
		...ESSENTIAL,
		note: 'Plays the full animation under reduced motion. By default the content appears without animation.'
	}
];

export const motionModule: FoundationModule = {
	subpath: '@hyzer-labs/ui/motion',
	summary:
		'The duration and easing tokens as numbers and functions, drop-in versions of the Svelte transitions that use them, scroll-reveal attachments, and a view-transition helper. Everything respects reduced motion unless you opt out for a single use.',
	entries: [
		{
			name: 'durations',
			kind: 'const',
			route,
			summary:
				'The --hz-duration-* tokens as plain millisecond numbers (fast, base, slow). Use them for transition params, Tween and Spring config, and Element.animate().'
		},
		{
			name: 'easingCss',
			kind: 'const',
			route,
			summary:
				'The --hz-ease-* tokens as exact cubic-bezier() CSS strings (standard, in, out). Use them for Element.animate() and inline timing functions.'
		},
		evaluator('easeStandard', 'standard (--hz-ease-standard)'),
		evaluator('easeIn', 'in (--hz-ease-in)'),
		evaluator('easeOut', 'out (--hz-ease-out)'),
		{
			name: 'cubicBezier',
			kind: 'function',
			route,
			signature:
				'cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number',
			summary:
				'Builds a JS easing function from the control points of a CSS cubic-bezier() curve. It returns 0 at t = 0 and 1 at t = 1. Throws if x1 or x2 is outside 0 to 1.',
			params: [
				{ name: 'x1', type: 'number', default: '—', note: 'Must be within 0 to 1.' },
				{ name: 'y1', type: 'number', default: '—' },
				{ name: 'x2', type: 'number', default: '—', note: 'Must be within 0 to 1.' },
				{ name: 'y2', type: 'number', default: '—' }
			]
		},
		{
			name: 'parseCubicBezier',
			kind: 'function',
			route,
			signature: 'parseCubicBezier(css: string): [number, number, number, number]',
			summary:
				'Reads the four control-point numbers out of a cubic-bezier(...) CSS string. Pair it with cubicBezier to turn a token into an easing function. Throws on any other string.',
			params: [
				{
					name: 'css',
					type: 'string',
					default: '—',
					note: 'For example cubic-bezier(0.2, 0, 0, 1).'
				}
			]
		},
		transition(
			'fade',
			'FadeParams',
			"A drop-in for the Svelte fade transition that uses the library's timing tokens and collapses under reduced motion. Use it with transition:, in: or out:.",
			{ duration: 'durations.fast', easing: 'easeStandard' }
		),
		transition(
			'fly',
			'FlyParams',
			"A drop-in for the Svelte fly transition that uses the library's timing tokens and collapses under reduced motion. It eases out, so arrivals decelerate.",
			{ duration: 'durations.base', easing: 'easeOut' }
		),
		transition(
			'slide',
			'SlideParams',
			"A drop-in for the Svelte slide transition that uses the library's timing tokens and collapses under reduced motion.",
			{ duration: 'durations.base', easing: 'easeStandard' }
		),
		transition(
			'scale',
			'ScaleParams',
			"A drop-in for the Svelte scale transition that uses the library's timing tokens and collapses under reduced motion. It eases out, so arrivals decelerate.",
			{ duration: 'durations.base', easing: 'easeOut' }
		),
		{
			name: 'reveal',
			kind: 'attachment',
			route,
			signature: 'reveal(options?: RevealOptions): (node: Element) => () => void',
			summary:
				'Plays an entrance the first time the element scrolls into view. The element is hidden only once the page is running in the browser, so server-rendered and no-JavaScript readers always see the content. Under reduced motion it just appears. Use it as {@attach reveal()}.',
			params: [{ name: 'options', type: 'RevealOptions', default: '{}' }],
			types: [{ name: 'RevealOptions', props: revealOptionRows }]
		},
		{
			name: 'revealGroup',
			kind: 'attachment',
			route,
			signature: 'revealGroup(options?: RevealGroupOptions): (node: Element) => () => void',
			summary:
				'Reveals the direct children of a container with one shared observer, staggering each child by its position. Children are read once when the attachment runs, so children added later are not revealed. Use it as {@attach revealGroup({ stagger: 60 })}.',
			params: [{ name: 'options', type: 'RevealGroupOptions', default: '{}' }],
			types: [
				{
					name: 'RevealGroupOptions',
					props: [
						{
							name: '…RevealOptions',
							type: 'RevealOptions',
							default: '—',
							note: 'Every reveal option applies to each child.'
						},
						{
							name: 'stagger',
							type: 'number',
							default: '0',
							note: 'Extra delay in milliseconds per child, multiplied by its position (0, 1, 2, and so on).'
						}
					]
				}
			]
		},
		{
			name: 'viewTransition',
			kind: 'function',
			route,
			signature:
				'viewTransition(update: () => void | Promise<void>, options?: ViewTransitionOptions): ViewTransitionResult',
			summary:
				'Runs a DOM update inside a browser view transition. Where view transitions are unsupported, on the server, or under reduced motion, it runs the update directly and returns the same shape, so your code does not need to branch. It does not throw.',
			params: [
				{
					name: 'update',
					type: '() => void | Promise<void>',
					default: '—',
					note: 'Makes the DOM change.'
				},
				{ name: 'options', type: 'ViewTransitionOptions', default: '{}' }
			],
			types: [
				{
					name: 'ViewTransitionOptions',
					props: [
						{
							name: 'essential',
							type: 'boolean',
							default: 'false',
							note: 'Plays the real transition even under reduced motion.'
						}
					]
				},
				{
					name: 'ViewTransitionResult',
					props: [
						{ name: 'ready', type: 'Promise<void>', default: '—' },
						{ name: 'updateCallbackDone', type: 'Promise<void>', default: '—' },
						{ name: 'finished', type: 'Promise<void>', default: '—' },
						{ name: 'skipTransition', type: '() => void', default: '—' }
					]
				}
			]
		}
	]
};
