/** `@hyzer-labs/ui/config` records. */
import type { FoundationModule } from '../types.js';

const route = '/docs/foundation/config';

export const configModule: FoundationModule = {
	subpath: '@hyzer-labs/ui/config',
	summary:
		'The token engine behind the hyzer CLI. Write a config with defineConfig, resolve it, then generate the CSS sheet or grade the contrast. With no config, generateCss(resolveConfig()) produces exactly the shipped tokens.css.',
	entries: [
		{
			name: 'defineConfig',
			kind: 'function',
			route,
			signature: 'defineConfig(config: HyzerConfig): HyzerConfig',
			summary:
				'Returns the config you pass in, unchanged. Use it as the default export of hyzer.config.ts so your editor can type-check and autocomplete every key.',
			params: [{ name: 'config', type: 'HyzerConfig', default: '—' }],
			types: [
				{
					name: 'HyzerConfig',
					props: [
						{
							name: 'output',
							type: 'string',
							default: "'hyzer-tokens.css'",
							note: "Where hyzer generate writes the sheet, relative to the config file's directory. The --out flag overrides it and is relative to where you run the command."
						},
						{
							name: 'selector',
							type: 'string',
							default: "':root'",
							note: 'Scope the whole sheet under a class or id so a region can carry its own palette and still follow light and dark.'
						},
						{
							name: 'defaultThemeName',
							type: 'string',
							default: "'default'",
							note: 'Names the default theme, the one the tokens key describes. It cannot be dark.'
						},
						{
							name: 'tokens',
							type: 'HyzerTokensOverride',
							default: '—',
							note: 'Overrides for the default theme. Each group extends the shipped tokens: override a key or add a new one.'
						},
						{
							name: 'themes',
							type: 'Record<string, HyzerThemeOverride>',
							default: '—',
							note: 'Named themes keyed by their data-theme value. A theme takes the same groups as tokens. An entry named dark changes the built-in dark theme instead of replacing it.'
						},
						{
							name: 'icons',
							type: 'string[]',
							default: '—',
							note: 'Kebab-case Lucide icon names to include in the generated icon barrel, on top of the icons the components always need. Unknown names are reported as warnings.'
						},
						{
							name: 'utilities',
							type: 'boolean | { output?: string }',
							default: '—',
							note: 'Opt in to the utilities sheet. true writes hyzer-utilities.css next to the tokens sheet. An object sets a custom output path.'
						},
						{
							name: 'contrast',
							type: "{ level?: 'AA' | 'AAA' }",
							default: "{ level: 'AA' }",
							note: 'The contrast bar the report grades against: 4.5 to 1 for AA, 7 to 1 for AAA.'
						},
						{
							name: 'strict',
							type: 'boolean',
							default: 'false',
							note: 'Fail the run when a pairing misses the contrast bar or an icon name is unknown. The CLI --strict flag does the same.'
						}
					]
				},
				{
					name: 'HyzerTokensOverride',
					props: [
						{
							name: 'palette',
							type: 'Record<string, string | Record<string, string>>',
							default: '—',
							note: 'Raw hues (--hz-palette-*). One level of nesting makes a ramp, for example red: { 50: "#fef2f2" } gives --hz-palette-red-50.'
						},
						{
							name: 'color',
							type: 'Record<string, string>',
							default: '—',
							note: 'Structural roles (--hz-color-*).'
						},
						{
							name: 'intent',
							type: 'Record<string, string>',
							default: '—',
							note: 'Intent roles (--hz-intent-*). Point an intent at any color or variable, or add new ones.'
						},
						{ name: 'space', type: 'Record<string, string>', default: '—' },
						{ name: 'width', type: 'Record<string, string>', default: '—' },
						{
							name: 'typography',
							type: '{ fontSize?, fontFamily?, fontWeight?, lineHeight? }',
							default: '—',
							note: 'Each member is a Record<string, string>.'
						},
						{ name: 'radius', type: 'Record<string, string>', default: '—' },
						{ name: 'border', type: '{ width?: Record<string, string> }', default: '—' },
						{ name: 'shadow', type: 'Record<string, string>', default: '—' },
						{ name: 'zIndex', type: 'Record<string, string>', default: '—' },
						{
							name: 'motion',
							type: '{ duration?, ease? }',
							default: '—',
							note: 'Each member is a Record<string, string>.'
						},
						{
							name: 'density',
							type: '{ unit?: string; ladder?: Record<string, string> }',
							default: '—',
							note: 'unit sets --hz-density. ladder sets the four rung values, keyed depth1 to depth4. Set it under tokens only: a theme that sets ladder is an error.'
						},
						{
							name: 'components',
							type: 'Record<string, string>',
							default: '—',
							note: 'Per-component hooks keyed by the hook name without --hz-, for example buttonAccent. Set it under tokens only: a theme that sets components is an error.'
						}
					]
				}
			]
		},
		{
			name: 'resolveConfig',
			kind: 'function',
			route,
			signature: 'resolveConfig(config?: HyzerConfig): ResolvedConfig',
			summary:
				'Merges your config over the shipped tokens and validates the result. Pass the result to generateCss, generateUtilitiesCss, contrastReport or resolveIcons. Throws HyzerConfigError on an invalid config.',
			params: [
				{
					name: 'config',
					type: 'HyzerConfig',
					default: '{}',
					note: 'With no config this resolves to exactly the shipped token set.'
				}
			]
		},
		{
			name: 'HyzerConfigError',
			kind: 'class',
			route,
			signature: 'class HyzerConfigError extends Error',
			summary:
				'The error type for every configuration problem. The CLI prints it as a readable message. Catch it to tell a bad config apart from other failures.',
			params: [{ name: 'message', type: 'string', default: '—' }]
		},
		{
			name: 'generateCss',
			kind: 'function',
			route,
			signature: 'generateCss(resolved: ResolvedConfig, options?: GenerateOptions): string',
			summary:
				'Renders the token stylesheet from a resolved config. Write the string to a file and import it in place of tokens.css. In overrides mode, import it after tokens.css instead.',
			params: [
				{
					name: 'resolved',
					type: 'ResolvedConfig',
					default: '—',
					note: 'The result of resolveConfig.'
				},
				{ name: 'options', type: 'GenerateOptions', default: '{}' }
			],
			types: [
				{
					name: 'GenerateOptions',
					props: [
						{
							name: 'mode',
							type: "'full' | 'overrides'",
							default: "'full'",
							note: 'full is a complete sheet, imported instead of the shipped one. overrides holds only the tokens your config touched, imported after the shipped one.'
						},
						{
							name: 'selector',
							type: 'string',
							default: "':root'",
							note: 'Root selector for the sheet. Use a class to scope a theme to a subtree. The dark block matches .cls[data-theme="dark"] and [data-theme="dark"] .cls for a class .cls. When unset, the config selector applies.'
						},
						{
							name: 'intro',
							type: 'string[]',
							default: '—',
							note: 'Extra description lines placed in the generated header comment.'
						}
					]
				}
			]
		},
		{
			name: 'generateUtilitiesCss',
			kind: 'function',
			route,
			signature:
				'generateUtilitiesCss(resolved: ResolvedConfig, options?: GenerateUtilitiesOptions): string',
			summary:
				'Renders the opt-in utilities sheet: text, background, border and fill color classes for every role and intent, plus logical margin classes for every space step. Import the result explicitly, like a theme sheet.',
			params: [
				{
					name: 'resolved',
					type: 'ResolvedConfig',
					default: '—',
					note: 'The result of resolveConfig.'
				},
				{ name: 'options', type: 'GenerateUtilitiesOptions', default: '{}' }
			],
			types: [
				{
					name: 'GenerateUtilitiesOptions',
					props: [
						{
							name: 'intro',
							type: 'string[]',
							default: '—',
							note: 'Extra description lines placed in the generated header comment.'
						}
					]
				}
			]
		},
		{
			name: 'themeVars',
			kind: 'function',
			route,
			signature: 'themeVars(override: HyzerThemeOverride): Record<string, string>',
			summary:
				'Returns the custom properties a theme override sets, as a flat map of name to value. It includes the derived tokens a stylesheet block would carry. The theme attachment uses it to write a theme inline on one element. Throws HyzerConfigError on an invalid override.',
			params: [
				{
					name: 'override',
					type: 'HyzerThemeOverride',
					default: '—',
					note: 'The same shape as HyzerTokensOverride.'
				}
			]
		},
		{
			name: 'contrastReport',
			kind: 'function',
			route,
			signature: 'contrastReport(resolved: ResolvedConfig): ContrastReport',
			summary:
				'Grades a resolved config against the WCAG bar in the config (AA by default). It checks text roles and every intent on both surfaces in each theme, solid-intent text, and the Badge and Alert soft tints. Use it to check a palette change before you ship it.',
			params: [
				{
					name: 'resolved',
					type: 'ResolvedConfig',
					default: '—',
					note: 'The result of resolveConfig.'
				}
			],
			types: [
				{
					name: 'ContrastReport',
					props: [
						{
							name: 'rows',
							type: 'ContrastReportRow[]',
							default: '—',
							note: 'One graded pairing each.'
						},
						{
							name: 'unresolved',
							type: 'string[]',
							default: '—',
							note: 'Tokens that could not be resolved to a color. Their pairings are skipped.'
						},
						{
							name: 'skipped',
							type: 'string[]',
							default: '—',
							note: 'Themes that were not graded because a surface or the text role did not resolve. Any entry here fails the report.'
						},
						{
							name: 'pass',
							type: 'boolean',
							default: '—',
							note: 'True when every graded pairing passes and every theme was graded. A report that graded nothing never passes.'
						}
					]
				},
				{
					name: 'ContrastReportRow',
					props: [
						{
							name: 'id',
							type: 'string',
							default: '—',
							note: 'Stable pairing id, for example text:intent-danger/surface-muted.'
						},
						{
							name: 'mode',
							type: 'string',
							default: '—',
							note: 'The data-theme value this pairing belongs to.'
						},
						{ name: 'description', type: 'string', default: '—' },
						{ name: 'fg', type: '{ name: string; hex: string }', default: '—' },
						{ name: 'bg', type: '{ name: string; hex: string }', default: '—' },
						{
							name: 'clipped',
							type: 'boolean',
							default: '—',
							note: 'True when a color outside sRGB was clipped to be graded. The grade holds for an sRGB screen only.'
						},
						{ name: 'ratio', type: 'number', default: '—' },
						{ name: 'level', type: "'AAA' | 'AA' | 'AA Large' | 'Fail'", default: '—' },
						{ name: 'pass', type: 'boolean', default: '—', note: 'Passes the configured bar.' }
					]
				}
			]
		},
		{
			name: 'resolveIcons',
			kind: 'function',
			route,
			signature: 'resolveIcons(resolved: ResolvedConfig): IconsResult | undefined',
			summary:
				'Works out which icons the generated barrel will export: the core set plus the icons list in the config. Returns undefined when the config has no icons key.',
			params: [
				{
					name: 'resolved',
					type: 'ResolvedConfig',
					default: '—',
					note: 'The result of resolveConfig.'
				}
			],
			types: [
				{
					name: 'IconsResult',
					props: [
						{
							name: 'names',
							type: 'string[]',
							default: '—',
							note: 'The final list: core icons alphabetically, then your extras alphabetically, without duplicates.'
						},
						{
							name: 'coreCount',
							type: 'number',
							default: '—',
							note: 'How many core icons ship regardless of config.'
						},
						{
							name: 'configuredCount',
							type: 'number',
							default: '—',
							note: 'Valid configured names beyond the core set.'
						},
						{
							name: 'unknown',
							type: 'string[]',
							default: '—',
							note: 'Configured names that are not Lucide icons. They are left out of names.'
						},
						{
							name: 'module',
							type: 'string',
							default: '—',
							note: 'The text of the generated icons.ts file.'
						}
					]
				}
			]
		},
		{
			name: 'softTints',
			kind: 'const',
			route: '/docs/foundation/contrast',
			summary:
				"The reference theme's soft-tint recipe as fractions of the intent color: Badge and Alert backgrounds in light and dark, plus the Badge text and Alert title mixes. Use it to grade your own tinted surfaces the way the contrast report does."
		}
	]
};
