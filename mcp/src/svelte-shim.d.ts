/**
 * Type-only stand-ins for the exports the docs source reads from `.svelte`
 * files, so this package can type-check the docs modules it bundles without
 * the Svelte toolchain.
 */
declare module '*.svelte' {
	const component: unknown;
	export default component;
	export interface PropRow {
		name: string;
		type: string;
		default: string;
		note?: string;
		noteHref?: string;
		required?: true;
	}
	export interface TypeTable {
		name: string;
		props: PropRow[];
	}
	export interface A11yLink {
		label: string;
		href: string;
	}
}
