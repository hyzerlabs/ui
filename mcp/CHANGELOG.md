# Changelog

All notable changes to `@hyzer-labs/mcp` are documented here.

## [0.1.0]

First release. A Model Context Protocol server for `@hyzer-labs/ui` with five
tools: `list_components`, `get_reference`, `search_docs`, `check_contrast` and
`validate_svelte`, plus the `hyzer://agents.md` resource. It reads the reference
data from the project's installed `@hyzer-labs/ui`, and falls back to a bundled
snapshot when the package is missing or has no data of its own.
