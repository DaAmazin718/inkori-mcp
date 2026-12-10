import { describe, expect, it, vi } from 'vitest'
import { handleBody, handleMessage, TOOLS, type McpDeps } from '../src/mcp'
import { artistSignupUrl, signupUrl, starterQuestions } from '../src/storyStarter'
import type { PublicArtist } from '../src/types'

const ARTIST: PublicArtist = {
  id: '11111111-2222-3333-4444-555555555555', name: 'Rin', styleName: 'Ink-storm shonen', headline: 'Fight scenes with weight', bio: 'I draw.',
  styles: ['Shonen'], skills: ['Inks'], genres: ['Action'], availability: 'open', links: [],
  url: 'https://www.inkori.studio/find-artists/11111111-2222-3333-4444-555555555555', samples: ['https://img/1.png'], updatedAt: null,
}

function deps(over: Partial<McpDeps> = {}): McpDeps {
  return { listArtists: vi.fn(async () => [ARTIST]), getArtist: vi.fn(async () => ARTIST), ...over }
}
const call = (name: string, args: unknown, d = deps()) =>
  handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, d)

describe('MCP protocol', () => {
  it('initializes and echoes a supported protocol version', async () => {
    const r: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }, deps())
    expect(r.result.protocolVersion).toBe('2025-03-26')
    expect(r.result.capabilities.tools).toBeDefined()
    expect(r.result.serverInfo.name).toBe('inkori')
  })

  it('falls back to the newest version for an unknown one', async () => {
    const r: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, deps())
    expect(r.result.protocolVersion).toBe('2025-06-18')
  })

  it('does not reply to notifications', async () => {
    expect(await handleBody({ jsonrpc: '2.0', method: 'notifications/initialized' }, deps())).toBeNull()
  })

  it('lists only read-only tools', async () => {
    const r: any = await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, deps())
    expect(r.result.tools.map((t: any) => t.name)).toEqual(TOOLS.map(t => t.name))
    for (const t of r.result.tools) expect(t.annotations.readOnlyHint).toBe(true)
  })

  it('rejects bad requests and unknown methods', async () => {
    expect(((await handleMessage({ id: 1, method: 'x' } as any, deps())) as any).error.code).toBe(-32600)
    expect(((await handleMessage({ jsonrpc: '2.0', id: 1, method: 'nope' }, deps())) as any).error.code).toBe(-32601)
    expect(((await call('nope', {})) as any).error.code).toBe(-32602)
  })

  it('handles batches', async () => {
    const r: any = await handleBody([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }], deps())
    expect(r).toHaveLength(1)
  })
})

describe('MCP tools', () => {
  it('find_artists only passes known filter values and defaults to open artists', async () => {
    const d = deps()
    const r: any = await call('find_artists', { style: 'Shonen', genre: 'Made up', keyword: '  fights ', limit: 99 }, d)
    expect(d.listArtists).toHaveBeenCalledWith({ style: 'Shonen', genre: null, skill: null, query: 'fights', openOnly: true, limit: 25 })
    expect(r.result.structuredContent.artists[0].portfolio_url).toBe(ARTIST.url)
  })

  it('find_artists points to signup when nobody matches', async () => {
    const r: any = await call('find_artists', {}, deps({ listArtists: async () => [] }))
    expect(r.result.structuredContent.count).toBe(0)
    expect(r.result.structuredContent.signup_url).toContain('utm_medium=mcp')
    expect(r.result.structuredContent.artist_signup_url).toContain('/join/artist?')
  })

  it('get_artist validates the id and hides unlisted artists', async () => {
    expect(((await call('get_artist', { artist_id: 'x' })) as any).result.isError).toBe(true)
    const hidden: any = await call('get_artist', { artist_id: ARTIST.id }, deps({ getArtist: async () => null }))
    expect(hidden.result.isError).toBe(true)
  })

  it('turns data errors into a tool error, not a crash', async () => {
    const r: any = await call('find_artists', {}, deps({ listArtists: async () => { throw new Error('db down') } }))
    expect(r.result.isError).toBe(true)
    expect(r.result.content[0].text).not.toContain('db down')
  })

  it('story questions are questions, never story content', async () => {
    const r: any = await call('story_starter_questions', { genre: 'Action' })
    const qs = r.result.structuredContent.questions
    expect(qs.length).toBeGreaterThan(5)
    for (const q of qs) expect(q.question.trim().endsWith('?')).toBe(true)
  })
})

describe('Bible help tools', () => {
  it('bible_questions returns questions only, grouped by section', async () => {
    const all: any = await call('bible_questions', {})
    expect(all.result.structuredContent.sections.map((s: any) => s.section)).toEqual(['characters', 'places', 'world_rules', 'canon', 'timeline'])
    const one: any = await call('bible_questions', { section: 'places' })
    expect(one.result.structuredContent.sections).toHaveLength(1)
    for (const q of one.result.structuredContent.sections[0].questions) expect(q).not.toHaveProperty('answer')
  })

  it('send_bible_answers_to_inkori returns a review link with the answers after #, and saves nothing', async () => {
    const d = deps()
    const r: any = await call('send_bible_answers_to_inkori', { entries: [{ section: 'characters', answers: [{ question_id: 'c_name', answer: 'Aya' }] }] }, d)
    const link = new URL(r.result.structuredContent.link)
    expect(link.origin + link.pathname).toBe('https://www.inkori.studio/bible-import')
    expect(link.search).toBe('')
    expect(link.hash.startsWith('#v1.')).toBe(true)
    expect(d.listArtists).not.toHaveBeenCalled()
  })

  it('send_bible_answers_to_inkori refuses entries without a name', async () => {
    const r: any = await call('send_bible_answers_to_inkori', { entries: [{ section: 'places', answers: [{ question_id: 'p_first', answer: 'Dark' }] }] })
    expect(r.result.isError).toBe(true)
    expect(r.result.content[0].text).toContain('p_name')
  })
})

describe('agent copy', () => {
  it('adds genre questions and clamps the count', () => {
    expect(starterQuestions('sci fi', 50).some(q => q.topic === 'Change')).toBe(true)
    expect(starterQuestions(null, 3)).toHaveLength(3)
  })

  it('tags signup links for attribution', () => {
    const u = new URL(signupUrl('mcp', 'about me!'))
    expect(u.pathname).toBe('/auth/signup')
    expect(u.searchParams.get('utm_source')).toBe('ai_assistant')
    expect(u.searchParams.get('utm_campaign')).toBe('about_me_')
  })

  it('sends artists to the artist door, not writer signup', () => {
    const u = new URL(artistSignupUrl('directory', 'empty_artist'))
    expect(u.pathname).toBe('/join/artist')
    expect(u.searchParams.get('utm_medium')).toBe('directory')
  })

})
