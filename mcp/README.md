# @hyzer-labs/mcp

A [Model Context Protocol](https://modelcontextprotocol.io) server for
[@hyzer-labs/ui](https://design.hyzer.sh). It gives a coding agent the
library's reference for the version your project has installed, and checks the
Svelte the agent writes before it reaches you.

## Tools

| Tool              | What it does                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `list_components` | Every component and subpath module, with a one-line description and its import line.                                                 |
| `get_reference`   | One component's or module's props, types, required props, styling hooks and accessibility notes.                                     |
| `search_docs`     | Searches the docs for a topic, prop name or CSS custom property.                                                                     |
| `check_contrast`  | WCAG contrast ratio and AA/AAA result for two colors, for normal and large text.                                                     |
| `validate_svelte` | Checks Svelte code for invented props, wrong import paths, invalid intents, missing required props, deep imports and palette tokens. |

It also serves the `hyzer://agents.md` resource: the library's conventions for
coding agents. Every result names the library version it answers for and where
that reference came from.

## Use it

Add it to your agent's project config. For Claude Code, `.mcp.json`:

```json
{
	"mcpServers": {
		"hyzer": { "command": "npx", "args": ["-y", "@hyzer-labs/mcp"] }
	}
}
```

Setups for Cursor, VS Code, Codex, claude.ai and the remote server are on the
[Agents page](https://design.hyzer.sh/docs/agents#mcp-heading). The
`@hyzer-labs/sv` add-on can write these files for you.

The server reads the reference from `node_modules/@hyzer-labs/ui` in the folder
your agent starts it from. If that package is missing, or is a release from
before the data file existed, the server answers from a snapshot bundled with it.
Each result says so, and names the installed version when it can read one. In a monorepo,
start the agent from the folder that holds the installed package.

## Develop and test locally

Everything runs from this checkout. Nothing here publishes anything.

1. Generate the reference data in the repo root, then build the server. The
   build copies the data next to the bin as the bundled snapshot.

   ```sh
   cd <path-to-hyzer-ui>
   corepack pnpm run gen:mcp-data
   cd mcp
   corepack pnpm install
   corepack pnpm build
   ```

2. Run the package's own tests (they read the data generated in step 1):

   ```sh
   corepack pnpm test
   ```

3. Try it in another project, one that has the published `@hyzer-labs/ui`
   installed. Replace the path with your checkout if it differs. Either add it
   with the Claude Code command, run from the other project's folder:

   ```sh
   claude mcp add -s project hyzer -- node <path-to-hyzer-ui>/mcp/dist/stdio.mjs
   ```

   or put this in that project's `.mcp.json`:

   ```json
   {
   	"mcpServers": {
   		"hyzer": {
   			"command": "node",
   			"args": ["<path-to-hyzer-ui>/mcp/dist/stdio.mjs"]
   		}
   	}
   }
   ```

   Restart the agent so it launches the server. A published `@hyzer-labs/ui`
   0.8.0 has no `mcp-data.json`, so the server answers from the bundled
   snapshot. The server prints one line to stderr naming the version and
   source (`bundled` or `project`), and every tool result ends with a line such
   as `Reference for @hyzer-labs/ui 0.8.0 (from the snapshot bundled with this
server).` When the installed version differs from the snapshot's, or the installed copy
   ships no data of its own, the line says so too.

4. To check the server without an agent, drive it over stdio from the other
   project's folder. This sends the handshake and lists the tools:

   ```sh
   printf '%s\n' \
     '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"manual","version":"0"}}}' \
     '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
     '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
     | node <path-to-hyzer-ui>/mcp/dist/stdio.mjs
   ```

To try the `project` path, build the UI package (`corepack pnpm run package` in
the repo root), pack it, and install the tarball in the other project. The
server then reads its `mcp-data.json`, and results say "from the installed
package".

## Remote server

The site serves the same tools, minus `validate_svelte`, at
`https://design.hyzer.sh/mcp` from a Cloudflare Pages Function
(`functions/mcp.ts` in the repo). It reads `/mcp-data.json` from the site's
static assets and always answers for the latest release.

## Releasing

The server bundles a snapshot of the UI package's reference data, labelled
with the root `package.json` version. Release in this order:

1. Publish `@hyzer-labs/ui` (the `v*` tag) so that version is on npm.
2. Bump `version` in `mcp/package.json`, then push the tag `mcp-v<version>`.

If that version is not on npm yet, `publish-mcp.yml` stops without publishing.
