# @hyzer-labs/ui

A headless, accessible Svelte 5 component library. It ships structure,
behavior, and accessibility, and leaves the look to you.

## Requirements

- Svelte ^5.32

## Installation

```sh
pnpm add @hyzer-labs/ui
```

## Usage

```svelte
<script>
	import { Button } from '@hyzer-labs/ui';
	import '@hyzer-labs/ui/tokens.css'; // optional design tokens
	import '@hyzer-labs/ui/theme'; // optional reference theme
</script>

<Button>Click me</Button>
```

### Subpath imports

| Import                                        | Description                                |
| --------------------------------------------- | ------------------------------------------ |
| `@hyzer-labs/ui`                              | All components                             |
| `@hyzer-labs/ui/tokens`                       | Token names & metadata (JS)                |
| `@hyzer-labs/ui/tokens.css`                   | CSS custom property tokens                 |
| `@hyzer-labs/ui/reset.css`                    | Structural CSS reset (optional)            |
| `@hyzer-labs/ui/icons`                        | SVG icon components                        |
| `@hyzer-labs/ui/utils`                        | Utility functions                          |
| `@hyzer-labs/ui/types`                        | Shared TypeScript types                    |
| `@hyzer-labs/ui/theme`                        | Reference theme (full CSS)                 |
| `@hyzer-labs/ui/theme/button.css`             | One component's styles                     |
| `@hyzer-labs/ui/theme/examples/ocean.css`     | Theme variant (token overrides)            |
| `@hyzer-labs/ui/theme/examples/docs/docs.css` | The docs site's own look (content starter) |

## Styling

The library ships in opt-in tiers. Take as much or as little as you want:

1. **Headless (default).** Components ship structure, behavior, and a11y only.
   Style them yourself via the stable `hz-*` classes and `data-*` attributes
   (`data-variant`, `data-intent`, `data-size`, `data-state`).
2. **Reset.** `@hyzer-labs/ui/reset.css` adapts
   [Josh Comeau's reset](https://www.joshwcomeau.com/css/custom-css-reset/) for
   structure only, with no colors or typefaces. It lives in the `hz-reset`
   cascade layer, below `hz-theme`, so everything else wins ties. Import it
   first.
3. **Tokens.** `@hyzer-labs/ui/tokens.css` defines the `--hz-*` custom
   properties: palette, semantic roles, type, spacing, radius, elevation, and
   motion. It also carries the `[data-theme="dark"]` role hook and the density
   spacing model, where a `--hz-density` grid unit drives `--hz-space-near` and
   `--hz-space-away`, tightened by each `data-density-shift` ancestor. That
   model is adapted from
   [Complementary Space](https://blog.damato.design/posts/complementary-space/).
4. **Reference theme.** `@hyzer-labs/ui/theme` is a complete, token-driven
   visual layer. Or cherry-pick per-component files, like
   `@hyzer-labs/ui/theme/button.css`.
5. **Example themes.** `theme/examples/ocean.css` restyles by overriding tokens
   alone. `theme/examples/terminal/terminal.css` is a standalone look that skips
   the reference theme entirely. `theme/examples/docs/docs.css` works
   differently again: it is the docs site's own reading chrome, layered over the
   reference theme, adding no palette of its own. See
   [Theme examples](https://design.hyzer.sh/docs/theming/examples) for how the
   three compare.

```svelte
<script>
	import '@hyzer-labs/ui/reset.css'; // 1. reset (optional)
	import '@hyzer-labs/ui/tokens.css'; // 2. tokens
	import '@hyzer-labs/ui/theme'; // 3. reference theme (optional)
	import '@hyzer-labs/ui/theme/examples/ocean.css'; // 4. example (optional)
</script>
```

### Overriding styles

Every component accepts a `class` prop, merged after its `hz-*` class. The
reference theme lives in the `hz-theme` cascade layer, so **any unlayered CSS of
your own wins**. A plain single-class selector is enough: no specificity fights,
no `!important`:

```svelte
<Button class="cta">Ship it</Button>

<style>
	:global(.cta) {
		border-radius: 9999px; /* beats the theme */
	}
</style>
```

For theme-wide tweaks, override tokens instead. Set `--hz-color-primary` on
`:root`, or on any subtree, and every component follows.

Themes are named, and `dark` is one of them. Set `data-theme="dark"` on any
element and that subtree follows, whether that element is `<html>` or one
`<section>` in the middle of a page. Define your own under `themes` in
`hyzer.config.ts`, then apply them by hand or with the `theme` attachment:

```svelte
<section {@attach theme('ocean')}>…</section>
```

The sheet also carries a `prefers-color-scheme` default, so following the system
setting needs no JavaScript. Only overriding it does.

## Config & CLI (optional)

The package ships the same generator that builds this library's own token
sheet. Describe your design system once in `hyzer.config.ts`, and the `hyzer`
CLI turns it into a token sheet, a trimmed icon barrel, and an optional utility
sheet. Every run also prints a WCAG contrast report.

```sh
npx hyzer init                   # scaffold hyzer.config.ts — every option, commented out
hyzer generate                   # write a complete token sheet
hyzer generate --mode overrides  # or a patch sheet with only your changes
hyzer generate --check --strict  # validate without writing; fail CI on any AA miss
```

TypeScript configs need Node 22.18 or newer; on older runtimes, name the file
`hyzer.config.mjs` instead.

You need neither the file nor the CLI to theme the library. Plain CSS overrides
work on their own. See
[Config & CLI](https://design.hyzer.sh/docs/foundation/config) for every option.

## Docs

Live at [design.hyzer.sh](https://design.hyzer.sh).

- [Getting Started](https://design.hyzer.sh/docs) — install, first component, the three styling tiers
- [Philosophy](https://design.hyzer.sh/docs/philosophy) — what every component commits to
- [Theming](https://design.hyzer.sh/docs/theming/overview) — tokens, named themes, styling components
- [Agents](https://design.hyzer.sh/docs/agents) — wiring this up to a coding agent
- [llms.txt](https://design.hyzer.sh/llms.txt) — the whole site, indexed for machines
- [llms-full.txt](https://design.hyzer.sh/llms-full.txt) — every component's props, styling hooks, and accessibility notes in one file
- [llms-full.json](https://design.hyzer.sh/llms-full.json) — the same reference as JSON, for keyed lookup
- [MCP server](https://design.hyzer.sh/docs/agents#mcp-heading) — look up a component, search the docs, check contrast, and validate generated Svelte from your coding agent

## Contributing

Working on the library itself? Commands, workflow, and releases are in
[CONTRIBUTING.md](./CONTRIBUTING.md).

## License

MIT — see [LICENSE](./LICENSE)
