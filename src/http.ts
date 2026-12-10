// A Fetch API handler for the MCP "streamable HTTP" transport (JSON replies).
// Works anywhere that speaks Request/Response: Next.js route handlers,
// Cloudflare Workers, Deno, Bun, Node 18+.
//
//   import { createMcpHandler } from 'inkori-mcp'
//   const handler = createMcpHandler({ listArtists, getArtist })
//   export const POST = handler, GET = handler, OPTIONS = handler
import { handleBody, type McpDeps } from './mcp'
import { SITE_ORIGIN } from './storyStarter'

const MAX_BODY_BYTES = 64 * 1024
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const rpcError = (code: number, message: string, status: number) => json({ jsonrpc: '2.0', id: null, error: { code, message } }, status)

export function createMcpHandler(deps: McpDeps | (() => McpDeps)) {
  const getDeps = typeof deps === 'function' ? deps : () => deps
  return async function handle(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    if (request.method !== 'POST') {
      // No server-initiated stream: the transport spec says to answer GET with 405.
      return new Response(`Inkori MCP server. POST JSON-RPC to this URL. See ${SITE_ORIGIN}/llms.txt`, {
        status: 405, headers: { ...CORS, Allow: 'POST, OPTIONS', 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) return rpcError(-32600, 'Request too large', 413)
    let body: unknown
    try { body = JSON.parse(raw) } catch { return rpcError(-32700, 'Parse error', 400) }
    const result = await handleBody(body, getDeps())
    // Notifications and responses get 202 with no body, per the MCP HTTP transport.
    if (result === null) return new Response(null, { status: 202, headers: CORS })
    return json(result)
  }
}
