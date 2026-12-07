/** `@hyzer-labs/ui/tokens` records. */
import type { FoundationEntry, FoundationModule } from '../types.js';

const entry = (name: string, route: string, summary: string): FoundationEntry => ({
	name,
	kind: 'const',
	route,
	summary
});

export const tokensModule: FoundationModule = {
	subpath: '@hyzer-labs/ui/tokens',
	summary:
		'The default token values as plain objects, for code that needs a token name or a value without parsing CSS. Keys are camelCase, and each group maps to CSS custom properties named --hz-<group>-<key>, with the key in kebab case: color.surfaceMuted is --hz-color-surface-muted. Nothing here touches the DOM, so it is safe to import on the server.',
	entries: [
		entry(
			'prefix',
			'/docs/theming/tokens',
			'The custom-property prefix every token shares. Use it when you build a variable name in code, for example `${prefix}-space-md`.'
		),
		entry(
			'palette',
			'/docs/foundation/colors',
			'The raw hues. Each key is `--hz-palette-<key>`. The `theme.dark` key holds the dark-mode overrides.'
		),
		entry(
			'color',
			'/docs/foundation/colors',
			'Structural color roles such as surface, text and border. Each key is `--hz-color-<key>`. Style components with these, not with the palette. The `theme.dark` key holds the dark-mode overrides.'
		),
		entry(
			'intent',
			'/docs/foundation/colors',
			'Colors that carry meaning: neutral, primary, secondary, danger, warning, success and info. Each key is `--hz-intent-<key>`.'
		),
		entry(
			'space',
			'/docs/foundation/spacing',
			'The fixed spacing scale. Each key is `--hz-space-<key>`.'
		),
		entry(
			'density',
			'/docs/foundation/spacing',
			'The density grid unit and the near and away multipliers for each nesting depth. The unit is `--hz-density`.'
		),
		entry(
			'width',
			'/docs/foundation/spacing',
			'Container width steps from sm to xl, plus full. Each key is `--hz-width-<key>`.'
		),
		entry(
			'typography',
			'/docs/foundation/typography',
			'Type tokens in four groups: fontSize, fontFamily, fontWeight and lineHeight. The variables are `--hz-font-size-<key>`, `--hz-font-family-<key>`, `--hz-font-weight-<key>` and `--hz-line-height-<key>`.'
		),
		entry(
			'radius',
			'/docs/foundation/borders-elevation',
			'Corner radius steps. Each key is `--hz-radius-<key>`.'
		),
		entry(
			'border',
			'/docs/foundation/borders-elevation',
			'Border widths under the `width` key: thin, thick and heavy. Each is `--hz-border-width-<key>`.'
		),
		entry(
			'shadow',
			'/docs/foundation/borders-elevation',
			'Elevation shadows. Each key is `--hz-shadow-<key>`.'
		),
		entry(
			'zIndex',
			'/docs/foundation/borders-elevation',
			'The stacking scale, from base up to modal. Each key is `--hz-z-<key>`.'
		),
		entry(
			'motion',
			'/docs/foundation/motion',
			'Duration and easing tokens under the `duration` and `ease` keys. They are `--hz-duration-<key>` and `--hz-ease-<key>`. For numeric milliseconds and easing functions, use the `@hyzer-labs/ui/motion` exports instead.'
		)
	]
};
