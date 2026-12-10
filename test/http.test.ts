import { describe, expect, it } from 'vitest'
import { createMcpHandler } from '../src/http'

const handler = createMcpHandler({ listArtists: async () => [], getArtist: async () => null })
const post = (body: string) => handler(new Request('http://localhost/mcp', { method: 'POST', body }))

describe('HTTP transport', () => {
  it('answers JSON-RPC over POST', async () => {
    const r = await post(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ jsonrpc: '2.0', id: 1, result: {} })
  })

  it('gives notifications a bare 202', async () => {
    const r = await post(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }))
    expect(r.status).toBe(202)
  })

  it('rejects bad JSON, huge bodies and GET', async () => {
    expect((await post('{nope')).status).toBe(400)
    expect((await post('x'.repeat(70 * 1024))).status).toBe(413)
    expect((await handler(new Request('http://localhost/mcp'))).status).toBe(405)
    expect((await handler(new Request('http://localhost/mcp', { method: 'OPTIONS' }))).status).toBe(204)
  })
})
