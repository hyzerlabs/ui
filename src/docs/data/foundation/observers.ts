/** `@hyzer-labs/ui/observers` records. */
import type { FoundationModule } from '../types.js';
import type { PropRow } from '../../PropsTable.svelte';

const route = '/docs/foundation/observers';

const ONCE = (when: string): PropRow => ({
	name: 'once',
	type: 'boolean',
	default: 'false',
	note: `Disconnect after ${when}.`
});

export const observersModule: FoundationModule = {
	subpath: '@hyzer-labs/ui/observers',
	summary:
		'Svelte attachments over the browser observer APIs, plus a screen reader announcer. They are safe to import on the server and do nothing there. They do not check reduced motion, so guard any motion you start from a callback yourself.',
	entries: [
		{
			name: 'intersect',
			kind: 'attachment',
			route,
			signature:
				'intersect(callback: IntersectCallback, options?: IntersectOptions): (node: Element) => () => void',
			summary:
				'Runs the callback when the element enters or leaves the viewport, using one IntersectionObserver. The first call can report a non-intersecting entry, so check entry.isIntersecting. Use it as {@attach intersect((entry) => ...)}.',
			params: [
				{
					name: 'callback',
					type: '(entry: IntersectionObserverEntry, observer: IntersectionObserver) => void',
					default: '—'
				},
				{ name: 'options', type: 'IntersectOptions', default: '{}' }
			],
			types: [
				{
					name: 'IntersectOptions',
					props: [
						ONCE('the first entry that is intersecting'),
						{
							name: '…IntersectionObserverInit',
							type: 'IntersectionObserverInit',
							default: '—',
							note: 'Passed straight to the observer.'
						}
					]
				}
			]
		},
		{
			name: 'resize',
			kind: 'attachment',
			route,
			signature:
				'resize(callback: ResizeCallback, options?: ResizeOptions): (node: Element) => () => void',
			summary:
				'Runs the callback when the element changes size, using one ResizeObserver. Use it as {@attach resize((entry) => ...)}.',
			params: [
				{
					name: 'callback',
					type: '(entry: ResizeObserverEntry, observer: ResizeObserver) => void',
					default: '—'
				},
				{ name: 'options', type: 'ResizeOptions', default: '{}' }
			],
			types: [
				{
					name: 'ResizeOptions',
					props: [
						{
							name: 'box',
							type: 'ResizeObserverBoxOptions',
							default: '—',
							note: 'Which box to observe. Passed to the native observer.'
						},
						ONCE('the first callback')
					]
				}
			]
		},
		{
			name: 'mutate',
			kind: 'attachment',
			route,
			signature:
				'mutate(callback: MutateCallback, options?: MutateOptions): (node: Element) => () => void',
			summary:
				'Runs the callback with the changes made to the element or its descendants, using one MutationObserver. Pass at least one observe option such as childList, or the browser throws. Use debounce to merge a burst of changes into one call. Use it as {@attach mutate((records) => ..., { childList: true })}.',
			params: [
				{
					name: 'callback',
					type: '(records: MutationRecord[], observer: MutationObserver) => void',
					default: '—'
				},
				{ name: 'options', type: 'MutateOptions', default: '{}' }
			],
			types: [
				{
					name: 'MutateOptions',
					props: [
						ONCE('the first callback'),
						{
							name: 'debounce',
							type: 'number',
							default: '0',
							note: 'Milliseconds to wait after the last change before calling once, with every record from the burst. At 0, it calls on each delivery. No call happens after the attachment is removed.'
						},
						{
							name: '…MutationObserverInit',
							type: 'MutationObserverInit',
							default: '—',
							note: 'Passed straight to the observer.'
						}
					]
				}
			]
		},
		{
			name: 'announce',
			kind: 'function',
			route,
			signature: 'announce(message: string, options?: { assertive?: boolean }): void',
			summary:
				'Speaks a message to screen readers through a hidden live region. Repeated identical messages are still read, and several calls in one frame collapse to the last one for each politeness level. It never moves focus, and it does nothing on the server.',
			params: [
				{ name: 'message', type: 'string', default: '—' },
				{
					name: 'options',
					type: '{ assertive?: boolean }',
					default: '{}',
					note: 'assertive: true interrupts the reader. The default is polite, for status and progress.'
				}
			]
		}
	]
};
