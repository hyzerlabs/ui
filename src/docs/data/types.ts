/**
 * Shared shape for the per-component doc modules.
 *
 * One component page's DocPage inputs, minus `name`: the registry in
 * index.ts supplies that as the object key, the same convention hooks.ts
 * uses for ComponentHooks. Keeping this in its own module (rather than
 * index.ts) lets every data/<slug>.ts import it without importing the
 * registry that imports them.
 */
import type { PropRow } from '../PropsTable.svelte';
import type { TypeTable, A11yLink } from '../DocPage.svelte';

export interface ComponentDoc {
	importLine: string;
	props?: PropRow[];
	/** Supporting item/option types rendered as sub-tables in the Props section. */
	types?: TypeTable[];
	/**
	 * Rest-forwarding note under the props table. Omit for
	 * REST_NOTE_DEFAULT; a string replaces it; `false` hides it (a component
	 * with no rest spread, e.g. Metatags).
	 */
	restNote?: string | false;
	/**
	 * Backtick-wrapped segments render as inline <code>, e.g. "sets `aria-busy`",
	 * and a blank line starts a new paragraph. That is the whole vocabulary:
	 * anything else, `**bold**` included, reaches the page as literal
	 * punctuation. Use a short sentence instead of emphasis.
	 */
	a11yNote?: string;
	/** APG pattern / MDN reference links rendered after the a11y note. */
	a11yLinks?: A11yLink[];
}

/** The standard rest-forwarding sentence — DocPage and the llms endpoints share it. */
export const REST_NOTE_DEFAULT =
	'Anything not listed above is forwarded as an attribute to the root element (or the native control in form components). So id, data-*, aria-*, and event handlers just work.';

export type FoundationKind = 'function' | 'attachment' | 'transition' | 'const' | 'class';

/** One export of a runtime subpath module, written for consumers (llms-full). */
export interface FoundationEntry {
	/** Exactly the export name. */
	name: string;
	kind: FoundationKind;
	/** Required for every kind except `const`, whose signature is derived from the live export. */
	signature?: string;
	/** One to three consumer-facing sentences. */
	summary: string;
	/** Href of the manifest page that covers it. */
	route: string;
	/** Positional parameters. */
	params?: PropRow[];
	/** Option objects and returned shapes, each named by its exported type. */
	types?: TypeTable[];
}

export interface FoundationModule {
	/** For example `@hyzer-labs/ui/motion`. */
	subpath: string;
	summary: string;
	entries: FoundationEntry[];
}
