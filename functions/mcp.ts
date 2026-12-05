/**
 * Cloudflare Pages Function: the remote MCP server at /mcp. The tools live in
 * `mcp/` (shared with the local server); this file only supplies the static
 * asset binding the reference data is read from.
 */
import { handleRemote, type AssetsBinding } from '../mcp/src/remote';

interface Env {
	ASSETS: AssetsBinding;
}

export const onRequest = ({ request, env }: { request: Request; env: Env }): Promise<Response> =>
	handleRemote(request, env.ASSETS);
