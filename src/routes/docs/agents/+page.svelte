<script lang="ts">
	import { Alert, Stack, CodeBlock } from '$lib';
	import DocIntro from '../../../docs/DocIntro.svelte';
	import { agentRules, importSurface, renderAgentsMd } from '../../../docs/agentRules';
	import IconInfo from '$lib/icons/generated/info.svelte';
	import WhereNext from '../../../docs/WhereNext.svelte';
	import { gettingStartedStep, nextSteps } from '../../../docs/nextSteps';

	const llmsCode = 'https://design.hyzer.sh/llms.txt';
	const llmsFullCode = 'https://design.hyzer.sh/llms-full.txt';
	const llmsFullJsonCode = 'https://design.hyzer.sh/llms-full.json';

	const mcpUrlCode = 'https://design.hyzer.sh/mcp';
	const mcpRemoteCommand = 'claude mcp add -t http -s project hyzer https://design.hyzer.sh/mcp';
	const mcpLocalCommand = 'claude mcp add -s project hyzer -- npx -y @hyzer-labs/mcp';
	const mcpClaudeCodeJson = [
		'{',
		'\t"mcpServers": {',
		'\t\t"hyzer": { "command": "npx", "args": ["-y", "@hyzer-labs/mcp"] }',
		'\t}',
		'}'
	].join('\n');
	const mcpCursorJson = mcpClaudeCodeJson;
	const mcpVscodeJson = [
		'{',
		'\t"servers": {',
		'\t\t"hyzer": { "type": "stdio", "command": "npx", "args": ["-y", "@hyzer-labs/mcp"] }',
		'\t}',
		'}'
	].join('\n');
	const mcpCodexToml = [
		'[mcp_servers.hyzer]',
		'command = "npx"',
		'args = ["-y", "@hyzer-labs/mcp"]'
	].join('\n');
	const mcpSvCommand = 'npx sv add @hyzer-labs/sv';

	// The file served at /agents.md, shown verbatim. What you copy here is
	// byte-identical to what the route returns.
	const agentsMd = renderAgentsMd();

	/** Split a markdown body on `inline code` so the page can render <code>. */
	function segments(body: string): { text: string; code: boolean }[] {
		return body
			.split(/(`[^`]+`)/)
			.filter(Boolean)
			.map((part) =>
				part.startsWith('`') && part.endsWith('`')
					? { text: part.slice(1, -1), code: true }
					: { text: part, code: false }
			);
	}

	// The shared onward links, minus this page itself.
	const sections = [gettingStartedStep, ...nextSteps].filter((s) => s.href !== '/docs/agents');
</script>

<svelte:head>
	<title>Agents — @hyzer-labs/ui</title>
</svelte:head>

<Stack gap="away">
	<DocIntro />

	<Stack
		as="section"
		gap="away"
		data-density-shift
		class="doc-section"
		aria-labelledby="llms-heading"
	>
		<h2 id="llms-heading">Point the agent at llms.txt</h2>
		<p>
			Every page on this site is indexed in a single machine-readable file, following the
			<a href="https://llmstxt.org" target="_blank" rel="noreferrer">llms.txt</a> convention. There is
			one line per page, with its URL and a one-sentence description of what it covers.
		</p>
		<CodeBlock code={llmsCode} />
		<p>
			<a href="/llms.txt" target="_blank" rel="noreferrer">Read it here</a>. It is generated from
			the same manifest that builds this site's navigation, so it cannot fall out of date with the
			docs it points at.
		</p>
		<p>
			The index is one line per page. For an agent that would rather fetch once than crawl, there is
			a companion file with the whole component reference in it: every component's props, styling
			hooks, and accessibility notes, in one document.
		</p>
		<CodeBlock code={llmsFullCode} />
		<p>
			<a href="/llms-full.txt" target="_blank" rel="noreferrer">Read llms-full.txt here</a>. The
			same reference is also available as JSON, built from the same walk, for an agent that wants to
			look a single component up by name rather than read the whole file.
		</p>
		<CodeBlock code={llmsFullJsonCode} />
		<p>
			<a href="/llms-full.json" target="_blank" rel="noreferrer">Read llms-full.json here</a>.
		</p>
	</Stack>

	<Stack
		as="section"
		gap="away"
		data-density-shift
		class="doc-section"
		aria-labelledby="mcp-heading"
	>
		<h2 id="mcp-heading">Connect the MCP server</h2>
		<p>
			An MCP (Model Context Protocol) server lets a coding agent ask questions instead of reading
			files. It can look up one component at a time, search the docs, and check a color pairing. The
			local server can also check the Svelte it just wrote. It offers five tools:
		</p>
		<ul>
			<li><code>list_components</code> lists every component and subpath module.</li>
			<li>
				<code>get_reference</code> returns one component's props, types, styling hooks and accessibility
				notes.
			</li>
			<li><code>search_docs</code> finds a topic, prop name or CSS custom property.</li>
			<li>
				<code>check_contrast</code> gives the WCAG contrast ratio and AA or AAA result for two colors.
			</li>
			<li>
				<code>validate_svelte</code> checks Svelte code for invented props, wrong import paths, deep imports,
				invalid intents, missing required props and palette tokens. It is only on the local server.
			</li>
		</ul>
		<p>
			There are two ways to run it. The remote server needs no install and always answers for the
			latest release. The local server runs on your machine and answers for the version your project
			has installed. Code you send to the local server never leaves your machine. The remote
			server's code does not store or log what you send it.
		</p>

		<h3 id="mcp-remote">Remote server: Claude Code</h3>
		<p>The remote server lives at this address.</p>
		<CodeBlock code={mcpUrlCode} />
		<p>In Claude Code, add it to your project with one command.</p>
		<CodeBlock code={mcpRemoteCommand} language="bash" />

		<h3 id="mcp-claude-ai">Remote server: claude.ai and Claude Desktop</h3>
		<p>
			Open Settings, then Connectors, and choose to add a custom connector. Paste the address above
			as the connector URL and save. These apps take a URL, so they use the remote server.
		</p>

		<h3 id="mcp-local-claude-code">Local server: Claude Code</h3>
		<p>
			Run the command below, or save the JSON as <code>.mcp.json</code> in your project root. The local
			server needs Node 22 or newer.
		</p>
		<CodeBlock code={mcpLocalCommand} language="bash" />
		<CodeBlock code={mcpClaudeCodeJson} title=".mcp.json" language="json" />

		<h3 id="mcp-local-cursor">Local server: Cursor</h3>
		<p>Save this as <code>.cursor/mcp.json</code> in your project.</p>
		<CodeBlock code={mcpCursorJson} title=".cursor/mcp.json" language="json" />

		<h3 id="mcp-local-vscode">Local server: VS Code</h3>
		<p>
			Save this as <code>.vscode/mcp.json</code>. VS Code names the top-level key
			<code>servers</code>, and each entry needs a <code>type</code>.
		</p>
		<CodeBlock code={mcpVscodeJson} title=".vscode/mcp.json" language="json" />

		<h3 id="mcp-local-codex">Local server: Codex</h3>
		<p>Add this to <code>~/.codex/config.toml</code>.</p>
		<CodeBlock code={mcpCodexToml} title="~/.codex/config.toml" language="toml" />

		<h3 id="mcp-sv-add">Set it up with sv add</h3>
		<p>
			The <code>@hyzer-labs/sv</code> add-on can write the Claude Code, Cursor and VS Code files for
			you. Choose the clients you use when it asks about the MCP server. It adds a
			<code>hyzer</code>
			entry and leaves any other servers alone.
		</p>
		<CodeBlock code={mcpSvCommand} language="bash" />
		<p>
			In a monorepo, start the agent from the folder that holds the installed
			<code>@hyzer-labs/ui</code>. If you start it from the repo root, the local server cannot find
			the package. It then answers from the snapshot bundled with the server, and says so in every
			result.
		</p>
	</Stack>

	<Stack
		as="section"
		gap="away"
		data-density-shift
		class="doc-section"
		aria-labelledby="imports-heading"
	>
		<h2 id="imports-heading">Where each import comes from</h2>
		<p>
			Components come from the package root. Everything else lives behind a named subpath, so an
			agent never has to guess whether something is a component, a utility, or a type.
		</p>
		<CodeBlock code={importSurface} language="ts" />
	</Stack>

	<Stack
		as="section"
		gap="away"
		data-density-shift
		class="doc-section"
		aria-labelledby="rules-heading"
	>
		<h2 id="rules-heading">House rules</h2>
		<p>
			These are the conventions that account for most of what generated code gets wrong with this
			library. They are also the contents of the AGENTS.md file below, so a rule stated here and a
			rule handed to an agent cannot drift apart.
		</p>

		{#each agentRules as rule (rule.title)}
			<h3>{rule.title}</h3>
			<p>
				{#each segments(rule.body) as seg, i (i)}{#if seg.code}<code>{seg.text}</code
						>{:else}{seg.text}{/if}{/each}
			</p>
			{#if rule.code}
				<CodeBlock code={rule.code.source} language={rule.code.lang} />
			{/if}
		{/each}
	</Stack>

	<Stack
		as="section"
		gap="away"
		data-density-shift
		class="doc-section"
		aria-labelledby="file-heading"
	>
		<h2 id="file-heading">Drop this in your repo</h2>
		<p>
			The rules above, as a file. It is generated from the same source as this page, so it never
			falls behind what you just read.
		</p>
		<Alert intent="info">
			{#snippet icon()}<IconInfo />{/snippet}
			Save this as <code>AGENTS.md</code> in your project root, where coding agents look for project instructions.
		</Alert>
		<CodeBlock code={agentsMd} title="AGENTS.md" language="markdown" collapsible />
		<p>
			You can also fetch it directly:
			<a href="/agents.md" target="_blank" rel="noreferrer">/agents.md</a>.
		</p>
	</Stack>

	<WhereNext items={sections} />
</Stack>

<style>
	p {
		margin: 0;
		line-height: var(--hz-line-height-base, 1.5);
	}

	h3 {
		margin: 0;
		font-size: var(--hz-font-size-lg, 1.4rem);
		font-weight: var(--hz-font-weight-semibold, 600);
	}
</style>
