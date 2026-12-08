# Changelog

All notable changes to `@hyzer-labs/ui` are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.9.0] — 2026-12-08

Coding agents get an MCP server that answers for the exact version you have
installed. A new `input` module gives games, maps and canvases one input
vocabulary for pointer, touch, pen and keyboard, with 2D and 3D cameras built
on it. Focus, current and selected states now stay visible in Windows high
contrast mode.

### Added

- **MCP server.** Coding agents can now look up one component at a time, search
  the docs and check a color pairing through a Model Context Protocol (MCP)
  server. The remote server is at `https://design.hyzer.sh/mcp`. The local
  server (`npx -y @hyzer-labs/mcp`) answers for the version your project has
  installed, and also validates generated Svelte. The Agents page has the
  setup for Claude Code, claude.ai, Cursor, VS Code and Codex.
- **`@hyzer-labs/ui/mcp-data.json`.** The reference data the local MCP server
  reads from your installed package. The site serves the same file at
  `/mcp-data.json`.
- **Required props are marked.** The props tables in the docs and in
  `llms-full` now flag each prop a component always needs.
- **Subpath APIs in `llms-full`.** `llms-full.txt` and `llms-full.json` now
  document the functions, options and token objects of every subpath module
  (`config`, `tokens`, `motion`, `observers`, `input` and `utils`), each with
  its signature, a short summary and a link to its docs page.
- **`@hyzer-labs/ui/input`.** One input vocabulary for pointer, touch, pen and
  keyboard. `controls` is a Svelte attachment that tells a tap from a drag,
  treats pinch and wheel as zoom, maps keys to named actions, and hands your
  code plain numbers through callbacks or a per-frame poll. `camera2d` and
  `camera3d` are DOM-free cameras that turn those events into pan, zoom
  toward the cursor, orbit and recenter. See the new Input page in the docs.

### Changed

- **Carousel's drag is now built on `controls`.** There is no behavior change.
- **Two quick taps on a Button no longer zoom the page on iOS.** The reference
  theme and the terminal example theme now set `touch-action: manipulation` on
  buttons, so two fast taps (such as pressing Zoom in twice) count as two clicks.

### Fixed

- **Focus stays visible in Windows high contrast mode.** That mode drops
  shadows and background tints, and some focus styles used only those. Text
  input, Combobox and file field wrappers, keyboard-focused Dropdown items
  and the active Combobox option now also get a transparent outline. High
  contrast mode draws it in a system color. Everywhere else it stays
  invisible.
- **Current and selected states stay visible in Windows high contrast mode.**
  The active tab, the current Toc link, the current nav Link and the current
  Pagination page get an underline. Carousel and Lightbox dots become rings,
  and the active dot fills in. Slider, RangeSlider and Toggle get borders on
  their tracks and thumbs, as do RangeSlider's fill and tick marks. The
  terminal example theme gets the same fixes for its tabs, toggle and
  pagination. Outside high contrast mode, nothing changes.

## [0.8.0] — 2026-08-12

Write your colors however CSS lets you write them. The contrast report and
the public contrast utilities now read every CSS color space, `color-mix()`
in all fifteen interpolation spaces, and relative color syntax with its
arithmetic. WCAG is defined on sRGB, so a color outside sRGB is graded on
its clipped equivalent and marked as such. Two accessibility gates are
fixed as well: a theme the report cannot read now fails `--strict` instead
of dropping out of the report, and the contrast utilities throw on a color
they cannot grade instead of returning `NaN`.

### Added

- **Author your colors in any CSS color space.** The contrast report and the
  public contrast utilities now read `oklch()`, `hsl()`, `hwb()`, `lab()`,
  `lch()`, `oklab()`, named colors, hex, and all nine spaces `color()`
  predefines: `srgb`, `srgb-linear`, `display-p3`, `a98-rgb`, `prophoto-rgb`,
  `rec2020`, `xyz`, `xyz-d50` and `xyz-d65`. Your colors always reached the
  sheet exactly as you wrote them. Now they are graded too.
- **`parseColor`** resolves any static, opaque CSS color to sRGB channels.
  It is exported from the package root and `@hyzer-labs/ui/utils`.
- **`color-mix()` is read in all fifteen spaces CSS can interpolate in.**
  That includes the four spaces with a hue (`hsl`, `hwb`, `lch`, `oklch`) and
  the direction the hue travels, so a `longer hue` mix is graded as the color
  it paints.
- **The report says when a color was outside sRGB.** WCAG is defined on sRGB,
  so a wider-gamut color is graded on its clipped equivalent. Those pairings
  are marked in the report, and `hyzer generate` names them. The ratio is
  still the right call for an sRGB screen. It is not measuring what a
  wide-gamut display paints.
- **Relative colors are read, arithmetic and all.**
  `oklch(from var(--brand) calc(l * 0.8) c h)` is graded as the color it
  computes to, in every CSS color function that takes the syntax. The origin
  can be a `var()` chain or a `color-mix()`. The origin color reaches the
  arithmetic as an 8-bit color, so deriving from a hue outside sRGB starts from its clipped
  equivalent. Those results are marked in the report, like any other clipped
  color.

### Changed

- **The contrast utilities take any CSS color, and now throw on one they
  cannot grade.** `contrastRatio`, `relativeLuminance`, `gradeContrast` and
  `mixSrgb` throw a `TypeError` naming the value when it cannot stand on its
  own: a `var()`, a `currentColor`, or a color with alpha. They used to
  return `NaN` and say nothing. `hexToRgb` is unchanged and still hex only.

### Fixed

- **A `color-mix()` whose percentages sum to under 100% is no longer graded
  as though it were opaque.** CSS scales the two weights to 100% and drops
  the result's alpha to match, so `color-mix(in srgb, a 30%, b 30%)` is a
  half-and-half mix at 60% alpha, not a 30/70 blend. The report graded the
  30/70 blend. A translucent color has no ratio of its own, so it is now
  reported as unresolvable.
- **A palette the contrast gate cannot read no longer reports as passing.**
  When a surface or the text role could not be resolved, its whole theme
  dropped out of the report. That left no rows to fail, so
  `hyzer generate --strict` exited 0 and the accessibility gate quietly
  stopped running. A palette written in `oklch()` did exactly that. An
  ungraded theme is now an error line and fails `--strict`, so a run that
  used to pass may report failures it was hiding. The most likely one is a
  role pointed at a `var()` your own stylesheet defines rather than the
  config. The report cannot follow it, so that theme is no longer graded on
  a guess.
- **`<Carousel layout="rail" loop>`: the prev button now wraps.** Paging back
  from the first item crosses the loop boundary while the smooth scroll is
  still animating, and the browser overwrote the wrap on the next frame,
  leaving the rail stuck at the start. The wrap now waits for the scroll to
  settle. Grabbing the rail mid-scroll also stops the animation instead of
  fighting it.

## [0.7.0] — 2026-08-05

The config is now where the whole design system is decided. A theme can
carry any token group, not only color. The per-component hooks are
reachable from `hyzer.config.ts`. The contrast bar and the sheet's scope
are config keys, and `hyzer generate --check` reads what is on disk. One
breaking change: the default theme is named `default` rather than `light`,
so `data-theme="light"` no longer selects anything. Add
`defaultThemeName: 'light'` to your config to keep the old name.

### Added

- **A theme is a token override** — `themes.<name>` accepts every group
  `tokens` accepts, so a theme can carry its own type scale, spacing, radii
  or motion rather than only color. `dark` still works without an entry.
- **Per-component theme hooks come from the config** — `tokens.components`
  sets `--hz-button-accent`, `--hz-badge-tint`, `--hz-loading-speed` and the
  rest, camelCased with no `--hz-` prefix. Each component page lists its own
  under Theme hooks.
- **Name the default theme whatever suits your system** — `defaultThemeName`
  renames the `:root` block and the `[data-theme='…']` rule that restores it.
- **Scope the sheet to a class** — `selector` in the config, or `--selector`
  on the command line, roots the whole sheet at a class or id instead of
  `:root`. A region keeps its own palette and still follows the page between
  light and dark. Run the generator once per config for as many scoped
  sheets as you need.
- **The contrast bar is yours to set** — `contrast: { level: 'AAA' }` grades
  against 7:1 instead of 4.5:1, and `strict: true` fails the run on a miss
  without needing the flag. The library's own hues are tuned to AA.
- **Set the density ladder from the config** — `density.ladder` sets the four
  rung values the near/away cascade looks up. A rung you declare in CSS still
  wins.
- **`hyzer generate --check` reads what is on disk.** It compares the token
  sheet, `icons.ts` and the utilities sheet against what a run would write,
  and reports any file that has drifted or was generated for a different mode
  or scope. A file that was never generated is reported but does not fail the
  run, so you can still generate at build time instead of committing the sheet.
- **`hyzer init` writes every option with its real default.** Uncomment any
  line in the scaffolded config to see the value the library actually uses.

### Changed

- **Breaking: the default theme is now named `default`.**
  `data-theme="light"` no longer selects anything, and `[data-theme='default']`
  is the block that re-asserts your default. To keep the old name, add
  `defaultThemeName: 'light'` to `hyzer.config.ts` and regenerate. `dark`
  keeps its name: that one is the platform's, not this library's.
- **Generated files are ASCII-only.** The sheets, `icons.ts` and the
  scaffolded config used to carry em-dashes and other non-ASCII characters in
  their comments, which your linter reads like any other content.

### Fixed

- **`color-scheme` follows the system preference.** On a site that sets no
  `data-theme`, a visitor whose system preferred dark used to get dark tokens
  with `color-scheme: light`. Native scrollbars, form controls and autofill
  stayed light against a dark page.
- **An overrides-mode sheet now carries the dark theme's own value for every
  token it overrides.** Before, a hue you changed under `tokens` with no
  `themes.dark` entry could paint your override on some elements in dark mode
  and the library's default on others. To use your own hue in dark, name it
  under `themes.dark`. Regenerating an existing overrides sheet may add
  declarations to its dark block.
- **The Ocean and Terminal example themes each had a dark pairing below WCAG
  AA** — both are fixed, and the contrast report now grades the color the
  sheet actually paints, so it can see misses like these.
- **The contrast report reads your configured tints.** Setting
  `--hz-badge-tint` or `--hz-alert-tint` used to leave the report grading the
  built-in recipe instead of your value.
- **`hyzer generate` writes beside your config file whether or not you set
  `output`.** With the key absent it used to write into the directory you ran
  the command from, even when it found a config elsewhere. `icons.ts` and the
  default utilities sheet follow the tokens sheet, as before, and `--out` is
  still relative to where you run the command. A sheet written by an earlier
  run stays where it was: delete it, or pass `--out` to keep writing to that
  path.
- **The palette banner no longer claims ramps are unsupported.** The library
  ships none, but a config can nest steps under a hue to generate
  `--hz-palette-<hue>-<step>`.

## [0.6.0] — 2026-08-04

A large round of fixes and additions, found while migrating a real site to
the library. Everything is additive, with no breaking changes.

### Added

- **Every form control hands you its element** — `bind:element` on
  TextInput, Textarea, Select, Checkbox, Toggle, Combobox, Slider,
  ColorInput, FileUpload, and Form; `bind:elementMin` / `bind:elementMax`
  on RangeSlider's two thumbs; `bind:elements` on RadioGroup. Focus a
  field from a keyboard shortcut without reaching into the DOM yourself.
- **Drive the Header drawer from your own code** — `bind:open` reads and
  writes the mobile drawer state, so a router hook can close it on
  navigation. Activating a drawer link closes it on its own.
- **Style nav links in one place** — `itemClass` on Nav puts one class on
  every rendered nav link, and `navItemClass` on Header forwards the same
  class to both of its Navs. An item's own `class` still handles
  exceptions. Footer links read `class` from their items too.
- **Collapse thresholds take a number** — Header's `mobileBreakpoint` and
  Toc's `breakpoint` accept a px number, for sites that have retuned the
  `--hz-width-*` scale. The named tiers stay CSS-only and unchanged. A
  number measures at runtime and falls back to the nearest named tier
  before hydration; an invalid number does nothing and warns in
  development.
- **Toc entries take a snippet** — `entry` replaces a link's content, so
  you can relabel the first entry or mark the current one. Toc keeps the
  `aria-current`, scroll, and URL-hash wiring either way.
- **Two more Split layouts** — `stackBelow="none"` never stacks, and
  `fraction="auto-end"` sizes the last column to its content while the
  first grows, without reversing visual order.
- **Alias the density scale to your own** — four public custom properties
  (`--hz-density-ladder-depth-1` through `-4`) back the `near` and `away`
  distances at each `data-density-shift` level. Override one anywhere and
  every distance built from it follows. The defaults are unchanged, so
  nothing moves until you set a rung. The Spacing docs page has the full
  table.
- Development-only warnings for three silent misuses: a Footer link
  carrying `children` (footer links are a flat list), a blank Footer
  column title, and a Metatags `url`/`canonical`/`image` that looks like a
  host without a scheme (it resolves as a relative path, which makes a
  broken `og:` URL).
- Component docs now say where unlisted props go, on every props table and
  in the `llms-full` endpoints.

### Changed

- **The reference theme fades the Header drawer out** — the same
  `allow-discrete` exit pattern Dropdown and Popover use. Browsers without
  support hide it instantly, as before.

### Fixed

- **A blank Footer column title no longer creates a nameless landmark** —
  the column renders as a plain block (links intact, no empty heading)
  instead of a `<nav aria-label="">`.
- Footer with `columns={[]}` renders no empty grid node.

## [0.5.0] — 2026-08-03

### Added

- **Custom intents work everywhere** — an intent your `hyzer.config.ts` adds
  under `tokens.intent` is now wired into every component that takes an
  intent. `hyzer generate` emits the reference-theme rules for it, so
  `<Badge intent="fairway">` paints with no CSS on your side. camelCase
  names, scoped sheets, and intents added under a named theme are all
  covered. Standalone themes keep authoring their own intent rules, and any
  rule you write yourself still wins over the generated wiring.

### Changed

- **Skeleton animation is calmer** — the default `--hz-skeleton-speed` moved
  from 1.4s to 1.8s. Override the hook to restore the old pace.
- Button, Banner, and Loading now share the same internal intent switch as
  Badge, Alert, and Blockquote. Their public hooks (`--hz-button-accent`,
  `--hz-banner-bg`, `--hz-loading-fill`) are unchanged and still win exactly
  as before.

### Fixed

- **Banner action buttons are legible again** — a `<Button>` in a Banner's
  `actions` snippet now takes the bar's own foreground/background pair, as
  documented. Previously the rule lost to Button's own styles and a solid
  button could sit illegibly on the intent fill.
- Multiple items in a Banner's `actions` snippet now align vertically and
  get a gap between them.

## [0.4.0] — 2026-08-02

### Added

- **`hyzer init`** — scaffolds a starter `hyzer.config.ts`. Every config
  option sits in that one file, commented out, and valid exactly as written.
  Uncomment what you need and run `hyzer generate`. The command refuses to
  overwrite an existing config. The file it writes is the same full reference
  the Config & CLI docs page shows.
- **Svelte CLI add-on** — a new companion package, `@hyzer-labs/sv`, sets up
  a SvelteKit project in one command: `npx sv add @hyzer-labs`. SvelteKit
  projects only. It installs
  `@hyzer-labs/ui`, imports the token and theme stylesheets, and wires them
  into the root layout. It can also scaffold `hyzer.config.ts` and add a
  `hyzer generate --check` gate to your project's `check` script. The add-on
  is Tailwind-aware. Run it alongside or after the `tailwindcss` add-on, and
  it keeps its own imports above Tailwind's. It pins the cascade order with a
  single `@layer` declaration. Options: `config`, `utilities`, and `reset`.
  Skip the reset if you keep Tailwind Preflight.

## [0.3.0] — 2026-08-01

### Added

- **Carousel `interactiveClones`** — an opt-in for looping rails whose cards
  rely on hover. A looping rail draws hidden copies of the cards near the wrap
  seam. By default those copies ignore the mouse, so tooltips and hover styles
  do not fire on them. `interactiveClones` lets hover reach the copies. They
  stay hidden from screen readers either way, so setting the prop is your
  assertion that slide content has no focusable elements. A link or button
  inside a copy would be reachable by keyboard while invisible to assistive
  tech, so development builds warn if they find one.
- **Accordion `meta` snippet** — per-item summary content that lives outside
  the heading: a price, a one-line teaser. It renders between the heading and
  the icon and receives the item, so one shared snippet serves the whole
  accordion. The trigger's accessible name stays the heading text alone. Place
  and style the slot with the new `.hz-accordion-meta` class. Put anything
  essential in the panel or heading as well, and let meta carry the
  visual-forward version of it.
- **Accordion title snippets receive their item** — `title` snippets are now
  called with their item, so a single shared snippet can render every row of a
  data-driven accordion. Existing no-argument snippets keep working unchanged.

### Changed

- **Tooltips, popovers, and dropdown menus animate out** in the reference
  theme — a short fade toward the trigger, skipped under reduced motion. The
  mechanism is plain CSS (`display`/`overlay` transitions with
  `allow-discrete`), so a custom theme can add its own exit animation the same
  way. Browsers without support hide them instantly, as before.

## [0.2.0] — 2026-07-31

### Added

- **Carousel `layout="rail"`** — a multi-visible card rail as a second layout
  on the existing Carousel. The rail is a native horizontal scroll container:
  touch, trackpad, wheel, keyboard, and the scrollbar all work out of the box,
  with a `snap` toggle (on by default), mouse drag-to-scroll, page-by-page
  prev/next buttons, and `loop` support that wraps continuously in both
  directions. Visible card count is controlled with `--hz-carousel-item-width`
  and `--hz-carousel-gap`. The single-slide layout is unchanged and remains
  the default.
- **Parallax + ParallaxLayer** — a layered parallax band driven entirely by
  CSS scroll-driven animations: no scroll listeners, no JavaScript motion.
  Layers take per-layer `x`/`y` travel (props or the `--hz-parallax-x`/`-y`
  custom properties for per-breakpoint tuning), stack behind or in front of
  in-flow content via `z`, and stay static wherever the browser lacks support
  or the visitor prefers reduced motion.
- **HorizontalScroll** — a full-viewport horizontally scrolling shell whose
  direct children flow as panels. The mouse wheel scrolls it sideways by
  default and hands control back to the page at either end (`wheel={false}`
  opts out); optional `snap`; keyboard-operable throughout. Pairs with
  `<Parallax axis="x">` for layers that drift as the shell scrolls.
- **Parallax `axis` prop** — `axis="x"` re-times a band's layers to horizontal
  crossing, so `y` travel becomes a vertical spread while the page (or a
  HorizontalScroll shell) moves sideways.

## [0.1.0] — 2026-07-31

Initial public release: the full component set, headless core with the
layered reference theme, design tokens, and the docs site at
[design.hyzer.sh](https://design.hyzer.sh).

[0.9.0]: https://github.com/hyzerlabs/ui/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/hyzerlabs/ui/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/hyzerlabs/ui/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/hyzerlabs/ui/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/hyzerlabs/ui/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/hyzerlabs/ui/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/hyzerlabs/ui/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/hyzerlabs/ui/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/hyzerlabs/ui/releases/tag/v0.1.0
