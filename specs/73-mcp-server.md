# 73: MCP server

> Design spec for review. Nothing here is built yet. The decisions (D1 to D8)
> carry a recommendation each; the requirements (`Rn`) describe the
> recommended v1. All open questions are settled (see Decisions at the end),
> so they are the Builder contract. Reviewer verifies each requirement and edge case as
> pass/fail.

### Goal

One MCP server that gives any coding agent (Claude Code, Cursor, VS Code,
Codex, claude.ai) the library's reference data for the exact version a project
has installed, and a validator that checks generated Svelte against the
library's rules before the code reaches a human.

### Context

- **What agents get today.** `/llms.txt`, `/llms-full.txt`, `/llms-full.json`
  (`src/docs/llms.ts`), `/agents.md` and the Agents page
  (`src/docs/agentRules.ts`), and `/search-index.json` with its scorer
  (`src/docs/searchIndex.ts`). All are prerendered from the registries the
  docs pages render (`src/docs/data/*.ts`, `src/docs/hooks`,
  `src/docs/manifest.ts`). Spec 72 adds the foundation APIs (motion,
  observers, input, utils, config, tokens) to llms-full; this spec assumes
  that data exists.
- **What those surfaces can't do.**
  - They describe the latest release. An agent in a project pinned to an
    older version reads props that don't exist there yet.
  - `llms-full.json` is about 300 kB (roughly 79k tokens). An agent either
    reads all of it or crawls pages.
  - Nothing checks what the agent wrote. The library's dev-only warnings fire
    in a browser, after the code ships to a dev server.
- **Every layer already avoids `fs`, `$app/*` and `Response`.** `llms.ts`
  and `searchIndex.ts` were written so that a Node process that is not
  SvelteKit can import them later (spec 56 Full-R9, spec 57 Search-R1). This
  spec is that later.
- **Hosting.** The site uses `@sveltejs/adapter-static`
  (`adapter({ fallback: '404.html' })` in `vite.config.ts`). It deploys to
  Cloudflare Pages through a Git-connected project, with design.hyzer.sh as
  its custom domain. No SvelteKit server route can exist. Pages Functions (a
  `functions/` directory deployed next to the static output) can, with no
  adapter change.
- **Packages.** `@hyzer-labs/ui` (0.8.0, one runtime dependency: `esm-env`,
  `bin: hyzer`). `@hyzer-labs/sv` lives in `sv-addon/` with its own
  `package.json`, CI job (`addon` in `.github/workflows/ci.yml`) and
  tag-triggered publish (`sv-v*`).

**Prior art**

| Project | Transport | Tools | Install |
|---|---|---|---|
| Svelte (`@sveltejs/mcp`) | Remote `https://mcp.svelte.dev/mcp` (HTTP), and local `npx -y @sveltejs/mcp` (stdio) | `list-sections`, `get-documentation`, `svelte-autofixer` (static analysis, meant to be called in a loop until clean), `playground-link` | `sv add mcp` with `ide` (claude-code, cursor, gemini, opencode, vscode, other) and `mcpSetup` (local or remote); also writes AGENTS.md |
| shadcn | Local only: `npx shadcn@latest mcp` | Browse, search and install registry items | `shadcn mcp init --client …` writes `.mcp.json` (Claude Code), `.cursor/mcp.json`, `.vscode/mcp.json` (`servers` key, not `mcpServers`); Codex is manual (`~/.codex/config.toml`) |
| Storybook (`@storybook/addon-mcp`) | HTTP at `/mcp` on the dev server | `list-all-documentation`, `get-documentation`, `get-documentation-for-story`, plus dev and test toolsets | Reads a components manifest the framework generates |

**The protocol right now.** There are two standard transports, stdio and
Streamable HTTP. HTTP+SSE is formally deprecated. The 2026-07-28 revision
makes the core stateless: no `initialize` handshake, no `Mcp-Session-Id`,
protocol version and capabilities sent in `_meta` on every request, a
`server/discover` method, and required `Mcp-Method` / `Mcp-Name` headers on
HTTP. Clients in the field still speak 2025-11-25 (with the handshake), so a
server shipped this winter has to answer both. The TypeScript SDK v2
(`@modelcontextprotocol/server`, with `zod` v4 as a peer dependency)
implements 2026-07-28 and has adapters for Node and web-standard runtimes.

---

## Design decisions

### D1. Transport: both, one core

**Recommendation: a local stdio server and a remote Streamable HTTP endpoint,
both running the same tool functions over different data.**

| | Local stdio | Remote HTTP at design.hyzer.sh/mcp |
|---|---|---|
| Claude Code, Cursor, VS Code, Codex | Yes | Yes |
| claude.ai and Claude Desktop custom connectors | No: connectors take a URL | Yes |
| Version-matched to the project | Yes: reads the installed package's data | No: always the latest release |
| Needs Node and an install | `npx` | Nothing |
| The validator sees your code | Stays on your machine | Sent to the site |

The "everywhere" in the brief requires the remote endpoint, because claude.ai
only takes a URL. Getting the version right requires the local server.
Svelte ships both for the same reasons. Each tool result names the version
and where its data came from (R4), so an agent can tell when the remote
answer is for a newer release than the project has installed.

The remote runs as a Cloudflare Pages Function at `functions/mcp.ts`. It is
stateless, sends JSON responses only (no SSE stream), and reads the
prerendered data file through `env.ASSETS`. The site stays on
`adapter-static`, and the rest of the site is unchanged.

### D2. Where the server lives: a new `@hyzer-labs/mcp` package

**Recommendation: a third package in `mcp/`, set up like `sv-addon/`. The
data ships in `@hyzer-labs/ui`. The server code does not.**

- `@hyzer-labs/ui` has one runtime dependency. The SDK, `zod` and the Svelte
  compiler (for the validator) do not belong in every app that installs
  buttons.
- The server reads the data from the project's own
  `node_modules/@hyzer-labs/ui`. One server release can then serve any
  library version that ships data, with no lockstep publishing.
- `npx -y @hyzer-labs/mcp` is the command every client config uses. This
  matches `npx -y @sveltejs/mcp`.

Rejected alternative: `npx @hyzer-labs/ui mcp` through the existing `hyzer`
bin. That means zero new packages and the version match is automatic. It
also means either the SDK becomes a dependency of the UI package, or the
library maintains its own JSON-RPC implementation across two protocol
revisions (D3). Decided: separate package.

### D3. SDK, not a hand-rolled JSON-RPC

**Recommendation: `@modelcontextprotocol/server` (SDK v2) plus `zod`.**

The tools themselves are pure functions over JSON. The hard part is the
protocol, which is moving:

- answering clients that send `initialize` (2025-11-25) and clients that send
  `_meta` on every request (2026-07-28)
- `server/discover`
- `Mcp-Method` header validation
- error code changes (`-32002` becomes `-32602`)
- `ttlMs` on list results

A hand-rolled server would come to about 200 lines, plus a conformance
burden every time the spec changes. The SDK's install size doesn't matter
for an `npx` tool that lives in its own package (D2).

### D4. Data packaging: one JSON file, inside `@hyzer-labs/ui`

**Recommendation: `dist/mcp-data.json`, exported as
`@hyzer-labs/ui/mcp-data.json`, generated during `package`. The site
prerenders the same file at `/mcp-data.json` from the same builder.**

Contents (R2): the llms-full JSON record for every component, spec 72's
foundation modules, the search index, the agents.md text, the export map the
validator checks imports against, the built-in intent names, and the package
version.

Size budget: under 600 kB raw, asserted in a test. Today's parts add up to
about 300 kB (llms-full) plus about 60 kB (search index) plus about 5 kB
(agents.md). Compressed in the tarball that is roughly 60 to 80 kB, which is
small next to `dist/icons/generated`.

Version skew: when a project's installed `@hyzer-labs/ui` predates this file,
the server falls back to a snapshot bundled at its own publish time and says
so in every result (R4).

### D5. Tools: five, and no prompts

**Recommendation:**

| Tool | Why it earns a slot |
|---|---|
| `list_components` | The first house rule is "prefer the library components". An agent can only do that if it knows what exists. The whole list is about 4 kB. |
| `get_reference` | One component's or one foundation module's props, types, styling hooks and accessibility notes, for the installed version. Replaces reading 79k tokens to find one table. |
| `search_docs` | For questions that aren't a name: "dark mode", "--hz-stack-gap", "aria-busy". It reuses spec 57's scorer unchanged. |
| `validate_svelte` | The tool that goes beyond reading docs. It catches the mistakes `agentRules` exists to prevent (invented props, wrong subpaths, invalid intents, palette tokens) before a human runs the code. Agents call it in a loop until it comes back clean, as with `svelte-autofixer`. |
| `check_contrast` | Agents choose theme colors and can't compute WCAG ratios in their heads. The tool wraps the existing `parseColor` / `contrastRatio` / `gradeContrast` code and gives the same verdict `hyzer generate` would. |

Agent rules ship two ways:

- the server's `instructions` field: a short paragraph naming the tools and
  the three rules that matter most
- a resource, `hyzer://agents.md`

No prompts in v1, because client support is uneven and nothing here needs a
template.

Deferred, with reasons:

- **`get_example`.** Docs examples are inline strings in `+page.svelte`, not
  data. Extracting them is its own project (deferred, decision 5).
- **`generate_config`.** A config is TypeScript the agent can already write
  from `get_reference('config')`. The contrast grading that makes configs
  risky is already covered by `check_contrast` and `hyzer generate --check`.
- **`playground_link`.** The site has no playground.

### D6. The validator: deterministic, from data only

**Recommendation: parse with `svelte/compiler` `parse()`, then walk the
result and apply rules that come only from `mcp-data.json`.** There is no
type-checking, no compile step and no network access. Each rule's source of
truth is generated data, so a rule cannot disagree with the docs. The rules
are in R6.

Required props need data the docs don't carry yet: "required" lives only in
note text today (`note: 'Required.'` in `breadcrumbs.ts`). v1 adds a
`required?: true` field to `PropRow` (R1b), and R6 gains a
`missing-required` rule that reads it.

### D7. Install integration: the `sv` add-on writes client config; `hyzer init` does not

**Recommendation: a new `mcp` option on `@hyzer-labs/sv`.** It's a
multiselect of `claude-code`, `cursor` and `vscode`, empty by default, and it
merges a `hyzer` entry into:

| Client | File | Key |
|---|---|---|
| Claude Code | `.mcp.json` | `mcpServers` |
| Cursor | `.cursor/mcp.json` | `mcpServers` |
| VS Code | `.vscode/mcp.json` | `servers`, with `"type": "stdio"` |

Codex (`~/.codex/config.toml`) and claude.ai are user-level settings, not
project files, so the Agents page documents them instead.

`hyzer init` stays a config scaffold. Adding a second job to it, plus
per-client file formats, would double its surface for users who mostly
arrive through `sv add` anyway.

### D8. Testing

**Recommendation:**

- The tool functions are pure, so test them directly with Vitest in `mcp/`.
- Test the protocol end to end with the SDK's client over an in-memory or
  stdio transport (R11).
- Test the data file in the UI repo's existing server project.
- Test the Pages Function once, with a request-level test that runs the
  handler against a stub `ASSETS`.

---

## Requirements

### R1. Data builder

`src/docs/mcpData.ts`, a pure module (no `fs`, `$app/*`, `@sveltejs/kit`,
`import.meta.glob` or `Response`), exports:

```ts
interface McpData {
  version: string;               // @hyzer-labs/ui package.json version
  site: string;                  // SITE from llms.ts
  components: LlmsFullJsonComponent[];   // buildLlmsFullJson().components
  foundations: FoundationEntry[];        // spec 72's records, as llms-full carries them
  search: SearchRecord[];        // buildSearchIndex(sources)
  agentsMd: string;              // renderAgentsMd()
  exports: Record<string, string[]>;     // subpath → exported names, '.' for the root
  intents: string[];             // built-in Intent names
}
function buildMcpData(sources: Record<string, string>, version: string): McpData;
```

Every field comes from an existing builder or registry. Nothing is authored
in this module. Sources for `exports`:

- each component's `importLine`
- the `importSurface` lines
- spec 72's foundation records

If those can't produce a complete map, the Builder stops and raises it. The
fallback is to read the packaged `dist/**/index.d.ts` with the TypeScript
compiler API in the R2 script (approved fallback, decision 6).

`intents` comes from the keys of `IntentRegistry`'s built-in entries, read
from the same place the Colors & Intent page reads them.

### R1b. `required` on prop rows

`PropRow` gains `required?: true`. Every component prop that its `$props`
type declares without `?` (and with no default) sets it, and no other prop
does. `data.spec.ts` enforces this both ways against each component's props
type, read with the same approach the existing data tests use for names. The
flag renders in the docs props table and in llms-full (a "Required" marker in
the Notes cell, or a column if that reads better; the Builder picks one and
uses it in both). Notes that only say "Required." drop that word once the flag
carries it.

### R2. Shipping the data

- `scripts/gen-mcp-data.ts` (run with `tsx`, as `gen:icons` is) reads the
  route sources with `fs.globSync('src/routes/docs/**/+page.svelte')`, calls
  `buildMcpData`, and writes `dist/mcp-data.json`. `package` runs it after
  `svelte-package`, so `prepublishOnly` and CI both produce it.
- `package.json` `exports` gets `"./mcp-data.json": "./dist/mcp-data.json"`.
  `publint` and `attw --pack` stay green.
- `src/routes/mcp-data.json/+server.ts` prerenders the same
  `buildMcpData(...)` output, with the route's `import.meta.glob` providing
  the sources. The route has the same shape as
  `src/routes/search-index.json/+server.ts`.
- The file is under 600 kB (R10).

### R3. The `@hyzer-labs/mcp` package

- Lives in `mcp/` with its own `package.json`, `bin: { "hyzer-mcp": … }`
  (so `npx -y @hyzer-labs/mcp` runs it), `engines.node` matching the UI
  package, and MIT license.
- Dependencies: `@modelcontextprotocol/server`, `zod`, and `svelte` (for
  `svelte/compiler` `parse`). There is no dependency on `@hyzer-labs/ui`; it
  reads the project's install (R4).
- `mcp/src/tools.ts` holds the five tools as pure functions of
  `(data: McpData, args)`. `mcp/src/server.ts` registers them with the SDK.
  `mcp/src/stdio.ts` is the bin. The remote (R8) imports `server.ts`.
- CI gets an `mcp` job beside `addon`. Publishing is tag-triggered (`mcp-v*`)
  with a trusted publisher, copying `publish-sv.yml`.
- Nothing in `mcp/` or `mcp-data.json` mentions Rust, Godot or any private
  repository (R10 checks it).

### R4. Data resolution and version reporting

At startup, the local server tries these sources in order:

1. **`project`:** `createRequire(<cwd>/package.json).resolve('@hyzer-labs/ui/mcp-data.json')`.
2. **`bundled`:** a snapshot copied into `mcp/dist` at the mcp package's
   build time, from the UI package's latest `mcp-data.json`.

The remote uses **`site`**: `/mcp-data.json` from `env.ASSETS`.

Every tool result's `structuredContent` carries `version` and `source`. The
text content ends with one line in this form:

> Reference for @hyzer-labs/ui 0.9.0 (from the installed package).

With `bundled`, the line also says the project's installed version, if one
can be read from its `package.json`, and that the two differ.

### R5. Tools

All inputs are validated with zod. Names match case-insensitively. Each tool
returns text content for the model plus `structuredContent` with an
`outputSchema`.

| Tool | Input | Output |
|---|---|---|
| `list_components` | none | `{ components: { name, group, description, importLine }[], foundations: { name, description, importLine }[] }`, in manifest order |
| `get_reference` | `name: string` (a component, e.g. `Button`, or a foundation module, e.g. `motion`, `@hyzer-labs/ui/input`) | The full record: props table, supporting types, rest note, styling hooks, a11y note, import line, absolute docs URL. Rendered as markdown in the same shape as one llms-full.txt section. |
| `search_docs` | `query: string`, `limit?: 1..20` (default 10) | `searchDocs(data.search, query, limit)` hits, as `{ label, context, url }` with absolute URLs |
| `validate_svelte` | `code: string` (max 50,000 chars), `intents?: string[]` (custom intents the project registers) | `{ ok: boolean, issues: Issue[] }` (R6) |
| `check_contrast` | `foreground: string`, `background: string` (any format `parseColor` accepts) | `{ ratio, normal: 'AAA'\|'AA'\|'fail', large: 'AAA'\|'AA'\|'fail', clipped: boolean }`, from `parseColor`, `contrastRatio`, `bestLevel` and `bestLevelLarge` in `src/lib/utils`. The mcp package imports the UI package's built `utils` at build time and bundles them, so it adds no runtime dependency. |

- `get_reference` with an unknown name returns `isError: true`. The text
  names the top three `search_docs` hits for that string, so the agent's
  next call is obvious.
- Resource: `hyzer://agents.md` (`text/markdown`), the `agentsMd` field.
- Server `instructions`, at most 600 characters:
  - prefer library components (`list_components`)
  - look a component up before using it (`get_reference`)
  - run `validate_svelte` on every Svelte file you write and fix until it
    returns ok
  - full conventions are in the `hyzer://agents.md` resource

### R6. `validate_svelte` rules

`Issue = { rule, severity: 'error' | 'warning', message, line, column, suggestion? }`.
Line and column are 1-based, from the parser's node positions. `ok` is true
when there are no errors (warnings allowed).

| Rule | Severity | Fires when | Message names |
|---|---|---|---|
| `parse` | error | `parse()` throws | The compiler's message and position. No other rule runs. |
| `unknown-export` | error | A named import from `@hyzer-labs/ui` or a subpath is not in `exports` for that subpath | The closest existing name (edit distance ≤ 2), if any |
| `wrong-subpath` | error | The name exists, but under another subpath (`defineConfig` from the root, `Button` from `/utils`) | The correct import line |
| `deep-import` | error | Any import specifier under `@hyzer-labs/ui/` that is not a key in `exports` (`@hyzer-labs/ui/dist/…`, `/components/Button.svelte`) | The public import for that name if it can be resolved |
| `unknown-prop` | error | An attribute on a library component that is not a documented prop, on a component whose `restNote` is absent (no rest spread) | The documented props closest to it |
| `unknown-prop` | warning | Same, on a component with a rest spread, when the attribute name has an uppercase letter (an invented prop; HTML attributes are lowercase) | That it passes through to the root element as an HTML attribute |
| `invalid-value` | error | A static string value for a prop whose documented type is a union of string literals, or `Intent`, that isn't one of them. `Intent` accepts `data.intents` plus the `intents` argument. | The allowed values |
| `missing-required` | error | A library component is used without a prop whose row has `required: true`, and the element has no spread (`{...props}`) that could supply it | The missing prop and its type |
| `palette-token` | warning | `--hz-palette-` appears in a `<style>` block or a `style` attribute | The house rule, and `--hz-color-*` / `--hz-intent-*` as the alternative |

What counts as a library component: a tag whose name was imported from
`@hyzer-labs/ui`. If the snippet has no `<script>` at all, a tag whose name
matches a component in `data.components` counts too. Dynamic values
(`{expr}`), spreads (`{...rest}`), `bind:`, `on*` handlers, `class`,
`aria-*` and `data-*` are never flagged by `unknown-prop` or
`invalid-value`. Issues sort by position.

### R7. Local server (stdio)

`npx -y @hyzer-labs/mcp` starts the stdio transport and resolves data
(R4) relative to `process.cwd()`. Clients launch it from the workspace root,
which is the case for Claude Code, Cursor and VS Code project configs. It
writes nothing to stdout except protocol messages; diagnostics go to stderr.
Exit code 1 with a stderr line if no data source resolves (not reachable in
a published build, since `bundled` always exists).

### R8. Remote server

`functions/mcp.ts` (a Cloudflare Pages Function):

- `POST /mcp`: Streamable HTTP, stateless, JSON responses only, through the
  SDK's web-standard transport. It answers both 2025-11-25 clients
  (handshake) and 2026-07-28 clients (`_meta`, `server/discover`,
  `Mcp-Method` headers).
- `GET /mcp`: `405 Method Not Allowed`, since there is no server-initiated
  stream. The spec allows this.
- Tools: `list_components`, `get_reference`, `search_docs` and
  `check_contrast`. **No `validate_svelte`** (decision 7): the Pages project is
  on the free plan, whose 10 ms CPU limit per request `svelte/compiler` would
  exceed. The remote's server instructions point to the local server for
  validation. Adding it later is one registration once the plan changes.
- Build: none of its own. Pages runs the repo's `build` script (`vite build`,
  adapter-static into `build/`) from the repo root and bundles `functions/`
  from that root automatically. The function's imports (the shared tool core
  in `mcp/`, the SDK, zod) must resolve from the root install, so they go in
  the root `devDependencies`, not only in `mcp/package.json`.
- Data: `env.ASSETS.fetch('/mcp-data.json')`, parsed once per isolate.
- Never logs request bodies.
- Rejects bodies over 100 kB with 413 before parsing.
- The rest of the site is unchanged. Every other path still serves static
  files and `404.html`.

### R9. `sv` add-on option

`@hyzer-labs/sv` gets an `mcp` option: a multiselect of `claude-code`,
`cursor` and `vscode`, default none (decision 4).

- For each choice it merges `hyzer: { command: 'npx', args: ['-y', '@hyzer-labs/mcp'] }`
  into the file and key from D7. VS Code adds `type: 'stdio'`.
- It uses the add-on's existing `transforms.json`. It creates the file when
  absent.
- It never replaces an existing `hyzer` entry, and never touches other
  servers.
- `nextSteps` gets a line naming the files written.

### R10. Guards

UI repo, server project:

- `mcp-data.json` built by `buildMcpData` holds every manifest component,
  every spec 72 foundation module and every `searchDocs` record.
- `version` equals `package.json`'s version.
- `JSON.stringify` length is under 600,000.
- No string in it matches `/\b(rust|godot)\b/i`.
- `src/docs/mcpData.ts` has no `fs`, `$app/`, `@sveltejs/kit` or
  `import.meta.glob` import (the same source check `searchIndex.spec.ts`
  does).

### R11. Agents page and agent files

`src/routes/docs/agents/+page.svelte` gets a section, "Connect the MCP
server", after "Point the agent at llms.txt". In consumer framing, with no
spec or process references, it covers:

- what the server offers: the five tools in a short list, and that the local
  server answers for the version the project has installed, and that
  `validate_svelte` is only on the local server
- **Remote:** the URL `https://design.hyzer.sh/mcp`, the Claude Code command
  (`claude mcp add -t http -s project hyzer https://design.hyzer.sh/mcp`),
  and the claude.ai connector steps
- **Local:** the `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json` and
  `~/.codex/config.toml` snippets, and the `sv add @hyzer-labs/sv` option
- that code sent to the remote validator is not stored, and that the local
  server keeps it on the machine

`renderAgentsMd()` and `INDEX_INTRO` in `llms.ts` each get one line pointing
at the MCP URL. The section's copy goes through the editor pass.

### R12. Changelog

UI `CHANGELOG.md`, unreleased: **Added** `@hyzer-labs/ui/mcp-data.json`, and
the MCP server on the Agents page. The `mcp/` package keeps its own
changelog, starting at 0.1.0.

---

### Responsive behavior

Only the Agents page section is visual.

- **Mobile (<640px):** client snippets stack, one `CodeBlock` per client,
  each with a visible heading (`h3`). Long URLs and JSON scroll inside the
  code block and never widen the document; the existing 375px no-overflow
  e2e sweep covers it.
- **Tablet and desktop:** the same stack. No tabs, so every snippet stays
  findable by in-page search and by the search index's headings.

### Accessibility

- New `h3` per client under the section's `h2`, each with a literal `id` so
  the search index picks them up (spec 57 Decision 3).
- Code blocks use the existing `CodeBlock`, with its labelled copy button.
- No new interactive controls, motion or color.

### Edge cases and error states

| Case | Expected |
|---|---|
| Project has `@hyzer-labs/ui` older than the first release with `mcp-data.json` | `source: 'bundled'`. Every result says the snapshot's version and the installed version differ. |
| No `@hyzer-labs/ui` installed (a fresh folder) | `bundled`, no mismatch note (installed version unknown). |
| pnpm strict `node_modules` | `createRequire` from the project's `package.json` resolves the direct dependency. Tested on a pnpm fixture. |
| Monorepo, client launched from the repo root, UI installed in a workspace package | Root resolution fails, so `bundled` is used with the note. Documented. Per-workspace resolution is a non-goal. |
| `get_reference('button')`, `get_reference('@hyzer-labs/ui/motion')` | Case-insensitive name match; a subpath resolves to its foundation module. |
| `get_reference('Buton')` | `isError: true`, top `search_docs` hits named (Button first). |
| `search_docs('')` | Empty result, not an error, matching `searchDocs`. |
| `validate_svelte` on invalid Svelte | One `parse` error, nothing else. |
| `validate_svelte` on a markup-only snippet | Known component tag names are checked as library components. |
| A local component named like a library one (`import Button from './Button.svelte'`) | Not checked: it wasn't imported from the library. |
| `<Button intent={x}>` | Not flagged (dynamic). |
| `<Button intent="brand">` with `intents: ['brand']` | Not flagged. Without the argument: `invalid-value`, naming the built-ins and the `intents` argument. |
| `<Card {...rest} fooBar>` | `fooBar` warned (camelCase, rest spread); the spread itself is ignored. |
| `code` over 50,000 chars | Zod rejection, `isError: true`, message names the limit. |
| `check_contrast('#fff', 'nonsense')` | `isError: true`, names the argument `parseColor` rejected. |
| `check_contrast` with a wide-gamut color | `clipped: true`, and the text says it was graded on its sRGB equivalent, as `hyzer generate` does. |
| Remote `GET /mcp` | 405. |
| Remote body over 100 kB | 413, no parse. |
| Remote, `/mcp-data.json` missing from the deploy | Every tool returns `isError: true` with "reference data unavailable"; the function does not throw. |
| Remote, client on 2025-11-25 (handshake) and client on 2026-07-28 (no handshake) | Both get tool lists and results. |
| `sv add` with `.mcp.json` already holding other servers | `hyzer` added; others untouched. With `hyzer` already present: unchanged. |
| `sv add` with a malformed `.vscode/mcp.json` | The add-on fails that file with a message naming it, and writes the others. (Behavior of `transforms.json` on parse failure needs confirming.) |

### Existing code to reuse

- `src/docs/llms.ts`: `buildLlmsFullJson()`, `SITE`, the per-component
  markdown section (`componentSection`, export it rather than re-rendering).
- `src/docs/searchIndex.ts`: `buildSearchIndex`, `searchDocs`, unchanged.
- `src/docs/agentRules.ts`: `renderAgentsMd`, `importSurface`.
- `src/routes/search-index.json/+server.ts`: the shape of the new prerendered
  route.
- `src/lib/utils` (`parseColor`, `contrastRatio`, `bestLevel`,
  `bestLevelLarge`): `check_contrast` is a wrapper, no new color math.
- `scripts/gen-icons.ts` and the `package` script: where the generator hooks
  in.
- `sv-addon/`: package layout, `tsdown` build, `transforms.json`, the CI job
  and `publish-sv.yml`, all copied for `mcp/`.
- `searchIndex.spec.ts`: the purity source-check idiom, and the
  `violations: string[]` → `toEqual([])` idiom.

### Test plan

Runner: **Vitest** in both repos' existing setups; **Playwright** for the
docs page.

**UI repo, server project: `src/docs/mcpData.spec.ts` (new).** R10's
assertions, plus:

- every `exports['.']` name is a component in `components` or a root
  re-export
- `wrong-subpath` fixtures in the mcp package resolve against this map

**`mcp/src/tools.spec.ts` (new).** Against a fixture built from the real
`buildMcpData` output:

- `list_components` order equals manifest order
- `get_reference` for every component name round-trips; unknown names list
  hits
- `search_docs('color')` returns spec 57's pinned top two
- `check_contrast('#000', '#fff')` is 21, AAA both sizes
- one positive and one negative fixture per R6 rule, and every row of the
  edge-case table that touches the validator

**`mcp/src/server.spec.ts` (new).** The SDK client over an in-memory
transport:

- `tools/list` names exactly five tools locally, and four on the remote
  (no `validate_svelte`), each with input and output schemas
- each tool's `structuredContent` validates against its `outputSchema`
- the resource reads back `agentsMd`
- `instructions` is at most 600 characters

**`mcp/src/resolve.spec.ts` (new).** Temp-dir fixtures: project data found;
no install → `bundled`; older install → `bundled` with mismatch note; a pnpm
layout.

**`mcp/src/remote.spec.ts` (new).** The Pages Function handler with a stub
`ASSETS`:

- handshake-style and `_meta`-style requests both answer
- GET returns 405, an oversized body returns 413
- missing data gives `isError`

**`sv-addon` tests.** Each client writes the right file and key; existing
entries are preserved; nothing is written with the option empty.

**e2e: `src/routes/landing.e2e.ts`.** `GET /mcp-data.json` returns 200 and
JSON with `version` and a `Button` component. The Agents page section's
headings are in the docs route sweep.

**Manual, once before release.** MCP Inspector against both transports;
Claude Code and claude.ai connector against the deployed URL.

### Gate

```sh
corepack pnpm check
corepack pnpm test:unit
corepack pnpm lint
corepack pnpm package && corepack pnpm exec publint && corepack pnpm exec attw --pack .
```

Plus `mcp/` and `sv-addon/` builds and tests. Use
`export PATH="/tmp/shim:$PATH"`. Commit on a feature branch, never to
`main`.

### Write scope

New:

- `src/docs/mcpData.ts`, `src/docs/mcpData.spec.ts`
- `scripts/gen-mcp-data.ts`
- `src/routes/mcp-data.json/+server.ts`
- `functions/mcp.ts`
- `mcp/` (package)
- `.github/workflows/publish-mcp.yml`

Changed:

- `package.json` (`exports`, `package` script)
- `src/docs/llms.ts` (export the section renderer, one intro line)
- `src/docs/agentRules.ts` (one line)
- `src/routes/docs/agents/+page.svelte`
- `.github/workflows/ci.yml` (an `mcp` job)
- `sv-addon/src/index.js` and its tests
- `src/routes/landing.e2e.ts`
- `CHANGELOG.md`

No component, CSS or token changes. No new runtime dependency in
`@hyzer-labs/ui`.

### Non-goals

- Example extraction and a `get_example` tool (deferred, decision 5).
- Config generation, a playground link, an install tool.
- Prompts, sampling, elicitation, tasks.
- Per-workspace data resolution in monorepos.
- A versioned remote (`/mcp?version=…`). The remote serves the latest
  release; the local server covers older versions.
- Auth, rate limiting beyond the body cap, and analytics on the remote.
- A `hyzer mcp` subcommand in the UI CLI.
- Conditional accessible-name checks (an icon-only `Button` without `ariaLabel`, and similar rules that depend on which other props are set). `missing-required` covers props that are always required.

---

### Decisions (2026-12-05)

1. **Package:** a new `@hyzer-labs/mcp` with the official SDK (D2, D3).
2. **Transport:** both in v1, local first. If the Pages project is on the free
   plan, the remote ships without `validate_svelte` (R8).
3. **`required` on prop rows:** yes, in v1 (R1b, `missing-required` in R6).
4. **`sv` option:** opt-in, default none (R9).
5. **Docs examples as data:** deferred to its own spec. No `get_example` in v1.
6. **Export map:** derive from data first; reading `dist/**/index.d.ts` with
   the TypeScript compiler API is an approved fallback (R1).
7. **Hosting:** the Pages project is on the free plan and runs the repo's
   `build` script from the repo root, so `functions/mcp.ts` needs no dashboard
   change. The remote ships without `validate_svelte` (R8).
8. **Server name:** `hyzer` (R9, R11).

### Open questions

None. The requirements are the Builder contract.
