# 72: Foundation APIs in llms-full

> Builder contract. Implement against this document. Reviewer verifies each
> requirement (`Rn`) and edge case as pass/fail. Builds on the existing
> `llms-full` endpoints (`src/docs/llms.ts`) and `specs/71-input-controls.md`
> (the `./input` subpath), and does not restate them.

### Goal

`/llms-full.txt` and `/llms-full.json` document every component, but the
subpath modules show up only as import lines. A coding agent that reads them
knows `reveal` exists and nothing about its options. After this spec, both files
also carry the public JavaScript API of every runtime subpath (`/config`,
`/tokens`, `/motion`, `/observers`, `/input`, `/utils`). Each entry gives the
export name, kind, signature, a plain-language summary, a table of params and
options, and the docs page that covers it.

### Context & conventions

- **Today.** `renderLlmsFull()` and `buildLlmsFullJson()` (`src/docs/llms.ts`)
  share one walk (`componentGroups()`) over the manifest's Components section.
  They render `componentDocs` (`src/docs/data/*.ts`, the same records the
  component pages render) and `hooks`. The only foundation content is
  `importSurface` (`src/docs/agentRules.ts:21`).
- **Runtime export inventory** (the real module namespaces, i.e. what
  `Object.keys(await import(...))` returns; 55 names):

  | Subpath | Runtime exports |
  | --- | --- |
  | `/config` | `defineConfig`, `resolveConfig`, `HyzerConfigError`, `generateCss`, `generateUtilitiesCss`, `themeVars`, `contrastReport`, `softTints`, `resolveIcons` |
  | `/tokens` | `prefix`, `palette`, `color`, `intent`, `space`, `density`, `width`, `typography`, `radius`, `border`, `shadow`, `zIndex`, `motion` |
  | `/motion` | `durations`, `easingCss`, `easeStandard`, `easeIn`, `easeOut`, `cubicBezier`, `parseCubicBezier`, `fade`, `fly`, `slide`, `scale`, `reveal`, `revealGroup`, `viewTransition` |
  | `/observers` | `intersect`, `resize`, `mutate`, `announce` |
  | `/input` | `controls`, `camera2d`, `camera3d` |
  | `/utils` | `hexToRgb`, `rgbToHex`, `mixSrgb`, `relativeLuminance`, `contrastRatio`, `gradeContrast`, `bestLevel`, `bestLevelLarge`, `parseColor`, `isNavHeading`, `cx`, `uid` |

  The table is a snapshot. R7's test against the live modules is the authority.
- **Why the source JSDoc cannot be the output.** Across these six directories,
  the non-test sources carry process residue that must never reach a consumer:
  requirement numbers and dated decision notes in `tokens/index.ts`,
  `config/generate.ts` and `config/schema.ts`, and a broken
  `"(, one place)"` stub in `observers/intersect.ts`. Coverage is uneven too:
  `rgbToHex` and `gradeContrast` have no JSDoc at all. Many comments explain
  implementation, which a consumer does not need. Options types also extend DOM
  lib types (`IntersectOptions extends IntersectionObserverInit`), which a
  compiler-API extractor would either flatten into noise or leave opaque.

---

### Requirements

**R1: Data source. Hand-curated records, held to the live modules by a test.**
*Decided:* curated data (option b), not a TypeScript compiler-API generator
(option a). The reasons:

- **JSDoc.** Generated output would need a cleanup pass over every JSDoc block
  in six directories first, plus a rule that keeps it clean afterwards. That is
  a larger write scope than the feature itself.
- **Readability.** An LLM reads a summary written for consumers far better than
  implementation notes.
- **Drift.** Option a needs a generator script, a committed generated file and
  a `specs/66`-style staleness check. Option b gets the drift guarantee that
  matters most (no undocumented export, no documented ghost) from one test
  against the real namespaces, the way `exports.spec.ts` already checks them.

The known ceiling: signature and option-table *text* is curated, so a changed
parameter type is not caught by a test. R7 catches every added, removed or
renamed export. Changing a signature means updating the record, and the
reviewer checks each record against its source declaration.

**R2: Record shape.** Add to `src/docs/data/types.ts` (beside `ComponentDoc`,
so the per-module files import a types module, not a registry):

```
type FoundationKind = 'function' | 'attachment' | 'transition' | 'const' | 'class';

interface FoundationEntry {
  name: string;        // exactly the export name
  kind: FoundationKind;
  signature?: string;  // required for every kind except 'const'; absent for 'const' (R4)
  summary: string;     // 1 to 3 sentences, consumer-facing (R9)
  route: string;       // href of a manifest page (R3)
  params?: PropRow[];  // positional parameters: name, type, default, note
  types?: TypeTable[]; // option objects and returned shapes, each named by its exported type
}

interface FoundationModule {
  subpath: string;     // '@hyzer-labs/ui/motion'
  summary: string;     // 1 to 3 sentences
  entries: FoundationEntry[];
}
```

- `PropRow` (`src/docs/PropsTable.svelte`) and `TypeTable`
  (`src/docs/DocPage.svelte`) are reused as-is. "No default" is
  `default: '—'`, the marker the component data already uses
  (`src/docs/data/button.ts`), so the two halves of the file read alike.
- **Kinds.** `attachment`: returns `(node) => cleanup`, used with
  `{@attach …}` (`reveal`, `revealGroup`, `intersect`, `resize`, `mutate`).
  `transition`: used with `transition:`/`in:`/`out:` (`fade`, `fly`, `slide`,
  `scale`). `class`: `HyzerConfigError`. `const`: a plain value (`durations`,
  `easingCss`, `softTints`, every `/tokens` export). Everything else, including
  `controls`, the cameras and the `ease*` evaluators, is `function`.
- **Signatures** copy the parameter list and return type from the source
  declaration, without default values (defaults go in `params` and `types`).
  Example: `reveal(options?: RevealOptions): (node: Element) => () => void`.
- **Types.** Types are not top-level entries. A type appears as a `TypeTable`
  on the entry that takes or returns it: `RevealOptions` on `reveal`,
  `ControlsOptions`, `Input` and `Frame` on `controls`, and so on. A type
  shared by two entries (`CameraOptions` and the `Camera` members on both
  cameras) is listed under each entry that uses it. A returned object's members
  (`Input.take()`, `Camera2D.transform()`) are rows in that type's table, with
  the method signature in the Type column.
- Options that extend a DOM init type (`IntersectionObserverInit`,
  `MutationObserverInit`) list the library's own options as rows, plus one row
  for the inherited fields: name `…IntersectionObserverInit`, note "Passed
  straight to the observer".

**R3: Files and routes.** One file per module, plus a registry:
`src/docs/data/foundation/{config,tokens,motion,observers,input,utils}.ts`,
each exporting one `FoundationModule`. `src/docs/data/foundation/index.ts`
exports `foundationModules: FoundationModule[]` in this order: config, tokens,
motion, observers, input, utils. That is the order of the import surface
(R8): set up tokens, then the runtime helpers. Each `route` is:

| Entries | `route` |
| --- | --- |
| all of `/config` except `softTints` | `/docs/foundation/config` |
| `softTints`; every `/utils` contrast function and `parseColor` | `/docs/foundation/contrast` |
| `prefix` | `/docs/theming/tokens` |
| `palette`, `color`, `intent` | `/docs/foundation/colors` |
| `space`, `density`, `width` | `/docs/foundation/spacing` |
| `typography` | `/docs/foundation/typography` |
| `radius`, `border`, `shadow`, `zIndex` | `/docs/foundation/borders-elevation` |
| `motion` (tokens) and all of `/motion` | `/docs/foundation/motion` |
| all of `/observers` | `/docs/foundation/observers` |
| all of `/input` | `/docs/foundation/input` |
| `cx`, `uid`, `isNavHeading` | `/docs/foundation/utilities` |

This mapping is what covers the token-only Foundation pages (Colors,
Typography, Spacing, Borders & Elevation): their JS mirror is a `/tokens`
entry pointing at them. Each `/tokens` summary names the CSS custom-property
pattern (for example ``each key is `--hz-space-<key>` ``). That is the whole
CSS-token summary. No separate token listing.

**R4: `const` signatures are derived, not written.** A `const` entry has no
`signature`. `llms.ts` renders one from the live export, through one helper
used by both renderers:

- string or number: `const prefix: '--hz'` (the value, JSON-quoted)
- plain object: `const space: { none, xs, sm, md, lg, xl }` (top-level keys in
  insertion order, nested objects not expanded, `theme` included where present)

`llms.ts` gets the live values by importing the six namespaces
(`import * as tokens from '$lib/tokens'`, etc.) into one
`subpath → namespace` map. All six are SSR-safe with no side effects
(`specs/71 R1` and each module's header), so this is safe in a prerendered
route. Token *values* are not printed: the variable names are what generated
code should use, and the values live in `tokens.css`.

**R5: llms-full.txt layout.** Reading straight through:

```
# @hyzer-labs/ui — full reference
> (two-line blurb, R8)
Index / Conventions lines (unchanged)
## Imports                            (unchanged block, plus R8's tokens line)
## Content … ## Forms                 (components, unchanged)
## @hyzer-labs/ui/config              (one ## per module, R3 order)
<module summary>
```ts
import { defineConfig, resolveConfig, … } from '@hyzer-labs/ui/config';
```
### defineConfig
<Kind>. Docs: https://design.hyzer.sh/docs/foundation/config
```ts
<signature>
```
<summary>
#### Parameters                       (only when params is non-empty)
| Name | Type | Default | Notes |
#### HyzerConfig                      (one per TypeTable, same columns)
…
## Foundation pages without a JavaScript API
- [Positioning](…): …                 (pageLink lines)
- [CSS Reset](…): …
```

- *Decided:* components first, then foundation. Most generated code is
  component code, and a reader that stops early (truncated context) gets the
  bigger half first. The Imports block at the top already names every
  subpath.
- The module's import line is derived from its entries' names in entry order.
  Never hand-written.
- `<Kind>` is the kind capitalised: `Function`, `Attachment`,
  `Transition`, `Constant`, `Class`.
- Tables reuse `propsTable()`, given a header argument so foundation tables
  read `| Name |` while component tables keep `| Prop |`. `cell()`/`code()`
  escaping applies unchanged.
- The last section lists, as `pageLink()` lines, the Foundation manifest pages
  that no entry's `route` points at (today: Positioning and CSS Reset). It is
  derived from the manifest minus the routes in use, so a new CSS-only
  Foundation page appears there with no edit. If the list is empty, the heading
  is omitted.
- The file still ends with exactly one trailing newline.

**R6: llms-full.json.** `LlmsFullJson` gains `foundation:
LlmsFullJsonFoundationEntry[]` after `components`. It is a flat array, one
record per entry, in the same order as the txt file:

```
export interface LlmsFullJsonFoundationEntry {
  name: string;
  module: string;        // '@hyzer-labs/ui/motion'
  kind: FoundationKind;
  route: string;         // site-relative, like components
  signature: string;     // the R4-derived form for consts
  summary: string;
  params: PropRow[];     // [] when none
  types: TypeTable[];    // [] when none
}
```

Both interfaces are exported from `llms.ts`, and `FoundationKind` is
re-exported there. Both renderers read one shared walk,
`foundationEntries()`, the counterpart of `componentGroups()`. That walk
resolves derived signatures, so the two files cannot disagree. The JSON
carries no module summaries and no link-only pages. It is for keyed lookup
(`foundation.find(f => f.name === 'reveal')`).

**R7: Coverage test against the real modules.** In `src/docs/llms.spec.ts`
(server project), using the `violations: string[]` → `toEqual([])` idiom:

- For each subpath, a static loader map
  (`'@hyzer-labs/ui/motion': () => import('$lib/motion')`, …). The sorted
  `Object.keys` of the namespace equals the sorted documented names, both
  ways. A violation names the subpath and the name, and says whether it is
  undocumented or documented but missing.
- Every `package.json` `exports` key whose value is an object with a `types`
  condition is either a documented subpath or in the exclusion list
  `['.', './icons', './icons/*', './types']`. A new JS subpath fails until it
  is documented or deliberately excluded.
- Entry names are unique across all modules, so keyed JSON lookup is
  unambiguous.
- Every `route` is an `href` in the manifest (`allRoutes`).
- `signature` is present for every non-`const` entry and absent for every
  `const` entry.
- `kind` matches the live value: `const` ⇒ not a function. `class` ⇒ a
  function whose `prototype` is an `Error` subclass. Every other kind ⇒
  `typeof === 'function'`.

**R8: Discovery and header copy.** Exact strings, then an editor pass (R9):

- `renderLlmsFull()` title: `# @hyzer-labs/ui — full reference` (was "full
  component reference"; keeps the title format `agents.md` uses).
- Its blurb: `> Every component's props, styling hooks and accessibility notes,
  and the functions and options of every subpath module, in one file.` The
  existing second line ("Generated from the same data…") stays.
- `INDEX_INTRO` (`llms.ts:48`) and `renderAgentsMd()` (`agentRules.ts:101`):
  `Every component's props and styling hooks, and every subpath module's
  functions and options, in one file: ${SITE}/llms-full.txt`.
- `importSurface` gains one line after `/config`:
  `import { space } from '@hyzer-labs/ui/tokens';         // token values in JS`,
  aligned to the existing comment column. Without it, the Imports block does
  not mention a module the file documents.
- The `llms.ts` module JSDoc is updated to say that the foundation half reads
  `src/docs/data/foundation/`, and that names are held to the live modules by
  the spec test.

**R9: Copy rules for every record.** Consumer-facing and plain:

- No spec numbers, `Rn`, dates, "decided", or process language.
- No mention of Rust, Godot, heffdotdev or any private repo.
- No em dashes in summaries or notes. The `'—'` "no default" marker (R2) is
  the one allowed use.
- Summaries say what the export does and when to reach for it, not how it is
  implemented.
- Defaults and notes match the source (the JSDoc is the fact source; rewrite
  its wording, never its facts).
- Where a docs page already states a rule (for example the press/tap
  lifecycle on Input), the summary may say it in one sentence. It must not
  contradict the page.

Run the `editor` agent over every new record and over R8's strings before
commit.

**R10: Changelog.** `CHANGELOG.md`, Unreleased, **Added**: one bullet saying
that `llms-full.txt` and `llms-full.json` now document the functions,
options and token objects of every subpath module. Consumer framing, editor
pass.

---

### Edge cases

| Case | Expected |
| --- | --- |
| A new runtime export added to any subpath index | R7 fails naming it as undocumented. |
| An export removed or renamed | R7 fails naming the documented ghost. |
| A new JS subpath added to `package.json` | R7 fails until documented or added to the exclusion list. |
| `/types` (type-only module) | Not documented as a module. Its types appear in the component prop tables that use them. Excluded in R7. |
| `/icons`, `/icons/*` | Not a foundation module. The Icons component section already covers usage and props. Excluded in R7. |
| A `const` whose value is a string (`prefix`) | Signature `const prefix: '--hz'`. |
| A `const` with a `theme` key (`palette`, `color`) | `theme` listed among the keys like any other. |
| An entry with no params and no types (`easeIn`) | Signature and summary only. No empty `#### Parameters` heading. In JSON, `params: []`, `types: []`. |
| A type column containing a union (`'x' \| 'y'`) | Escaped by `cell()`. The existing column-count test passes over the whole file, foundation tables included. |
| A note spanning lines in the source | Collapsed by `cell()` into one row. |
| Every Foundation page referenced by some route | The "without a JavaScript API" heading is omitted. |
| A Foundation page added with no JS API | Appears in that list automatically. |
| Component `###` headings vs foundation `###` headings | No collisions today: component labels are capitalised, exports are camelCase. The existing heading tests are scoped to the component half (Test plan). |
| `JSON.stringify` of an entry with an absent optional field | Never happens: JSON entries always carry `params` and `types` arrays and a `signature` string. |

### Existing code to reuse

- `componentGroups()` (`llms.ts:175`): the pattern for `foundationEntries()`.
  Same "one walk, two renderers" rule.
- `propsTable()`, `cell()`, `code()`, `pageLink()`, `SITE` in `llms.ts`.
  Parameterise `propsTable`'s first header. Do not copy it.
- `PropRow` (`src/docs/PropsTable.svelte`), `TypeTable`
  (`src/docs/DocPage.svelte`), `src/docs/data/types.ts` for the new types.
- `manifest`, `isSection`, `sectionPages`, `allRoutes` (`src/docs/manifest.ts`)
  for routes and the link-only page list.
- `src/lib/exports.spec.ts`: the pattern of importing real subpath namespaces
  in a server test.
- The source declarations and JSDoc under `src/lib/{config,tokens,motion,
  observers,input,utils}/`, as the fact source for every record (R9).

### Test plan

Runner: **Vitest**, `server` project, all in `src/docs/llms.spec.ts`.

- **R7**: all six bullets above.
- **Existing tests, re-scoped.** "One `###` per component page" and "group
  headings" run on the slice of the output before the first
  `## @hyzer-labs/ui/` line. `sectionFor()` keeps working unchanged. The
  header test asserts the new title. The JSON key-order test becomes
  `['site', 'imports', 'components', 'foundation']`.
- **Layout (R5).** The `## @hyzer-labs/ui/…` headings appear in R3 order,
  after the last component group heading. Under each, the `###` headings equal
  that module's entry names in order. Each module section contains its derived
  import line.
- **Spot checks.**
  - `reveal`'s section contains its signature, the `RevealOptions` heading and
    an `effect` row with default `'fly'`.
  - `controls` contains `ControlsOptions`, `Input` and `Frame` tables, and a
    `take` row.
  - `space` renders `const space: { none, xs, sm, md, lg, xl }`.
  - `prefix` renders `const prefix: '--hz'`.
  - Every entry's section contains `${SITE}${route}`.
- **Link-only pages.** The final section lists exactly the Foundation pages
  not referenced by any route (computed in the test from the manifest), as
  `pageLink` lines.
- **JSON (R6).** Round-tripped through `JSON.stringify`/`parse`.
  `foundation.map(f => f.name)` equals the txt `###` order for the foundation
  half. Every record has keys in the order `name, module, kind, route,
  signature, summary, params, types`. `reveal`'s record carries its signature
  and a `RevealOptions` type.
- **Copy guard (R9).** Over every module and entry `summary`, every
  `signature`, and every `PropRow` `name`, `type` and `note` in
  `foundationModules`: none matches
  `/specs\/|\bR\d+\b|Rust|Godot|heffdotdev|—/`. `PropRow.default` is
  checked against the same pattern minus the em dash. Report all violations
  at once.
- **Discovery (R8).** `renderLlmsIndex()` and `renderAgentsMd()` contain the
  new llms-full line. `importSurface` contains `@hyzer-labs/ui/tokens'`.
- The existing table-integrity and "no `undefined` cell" tests run over the
  whole file unchanged and must pass with the foundation half included.

### Gate

```sh
export PATH="/tmp/shim:$PATH"
corepack pnpm check
corepack pnpm test:unit
corepack pnpm lint
corepack pnpm exec vite build
```

`vite build` proves both prerendered routes still serialise. `pnpm` is not on
`PATH`, so use `corepack pnpm …` throughout. Commit on a feature branch,
never `main`, and do not push unless told.

### Non-goals

- **Rendering the Foundation docs pages from these records.** The pages
  explain their APIs in prose and demos and have no options tables to
  replace. Adding them is a design change to six pages, not a refactor.
  Because the records reuse `PropRow`/`TypeTable`, a later "API reference"
  block per page is one `PropsTable` per type.
- **A TypeScript compiler-API extractor, a generated file, or a staleness
  check** (R1).
- **Cleaning up JSDoc in `src/lib`.** It is not output under this design.
  Worth doing separately.
- **Root-package non-component exports** (`theme`, `tooltip`,
  `lightboxGroup`, `toFormErrors`, and the contrast functions re-exported from
  the root). Their component or theming pages cover them. The `/utils` entries
  document the contrast functions once.
- **`/types` and `/icons` as modules**, and token values (R4).
- **The CSS-only sheets** (`tokens.css`, `reset.css`, `utilities.css`,
  `theme`). They stay import lines and page links.
- **Any change to `llms.txt`'s structure** beyond R8's one line.

### Write scope

New: `src/docs/data/foundation/{index,config,tokens,motion,observers,input,utils}.ts`.

Changed: `src/docs/data/types.ts` (R2 types), `src/docs/llms.ts`,
`src/docs/llms.spec.ts`, `src/docs/agentRules.ts` (`importSurface` line and
the llms-full line), `CHANGELOG.md`.

No changes under `src/lib/`, to routes (`src/routes/llms-full.{txt,json}/`
already serve whatever the builders return), or to `package.json`. No new
dependencies.
