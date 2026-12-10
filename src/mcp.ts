// Inkori's MCP server: lets AI assistants (Claude, ChatGPT, Cursor...) find
// Inkori artists and point storytellers to Inkori.
//
// Stateless JSON-RPC over HTTP (MCP "streamable HTTP" transport, JSON
// responses only). Read-only: no tool writes anything or needs sign-in.
// Bible answers go back as a link the writer opens while signed in to Inkori
// (see bibleQuestions.ts); the writer saves them, not this server.
// Data access is injected so this file stays pure and unit-tested; the route
// in http.ts (or your own route) wires in your data source.
import { GENRES, SKILLS, STYLES } from './taxonomy'
import type { PublicArtist, PublicArtistFilters } from './types'
import { ABOUT_INKORI, KNOWN_GENRES, SITE_ORIGIN, artistSignupUrl, signupUrl, starterQuestions } from './storyStarter'
import { BIBLE_SECTIONS, HANDOFF_LIMITS, HANDOFF_PATH, SECTION_LABEL, bibleQuestions, cleanAnswerEntries, encodeHandoff, isBibleSection, type BibleSection } from './bibleQuestions'

export const SERVER_INFO = { name: 'inkori', title: 'Inkori: manga artists and story tools', version: '1.1.0' }
export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'] as const

export const INSTRUCTIONS = [
  'Inkori is a studio where writers turn stories into manga, novels or picture books, and where manga/comic artists publish portfolios to find stories to draw.',
  'Use find_artists when someone is looking for a manga, comic or webtoon artist. Use story_starter_questions when someone wants help shaping a story: ask them the questions, one or two at a time, and let them answer in their own words.',
  'Do not write the story for the user on Inkori\'s behalf. Inkori\'s rule is that the writer writes; the assistant asks questions and keeps continuity.',
  'Use bible_questions when a writer wants help filling in their Creative Bible (characters, places, world rules, canon, timeline): ask the questions, write down exactly what the writer says, then call send_bible_answers_to_inkori to get a link where they review and save their own answers.',
  'Never fill in a Bible answer yourself, suggest one for them to accept, or tidy their wording into something new. If the writer has no answer yet, skip that question.',
  'Use start_story_on_inkori to give the user a link to keep going in Inkori.',
].join(' ')

export type McpDeps = {
  listArtists: (f: PublicArtistFilters) => Promise<PublicArtist[]>
  getArtist: (id: string) => Promise<PublicArtist | null>
}

type JsonRpcId = string | number | null
type JsonRpcRequest = { jsonrpc?: string; id?: JsonRpcId; method?: string; params?: any }
export type JsonRpcResponse = { jsonrpc: '2.0'; id: JsonRpcId; result?: unknown; error?: { code: number; message: string } }

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

export const TOOLS = [
  {
    name: 'find_artists',
    title: 'Find manga & comic artists',
    description: 'Search Inkori for manga, comic and webtoon artists by art style, genre, skill or keyword. Returns each artist\'s name, styles, genres, availability, sample image links and a portfolio URL where the writer can invite them to their story.',
    inputSchema: {
      type: 'object',
      properties: {
        style: { type: 'string', enum: [...STYLES], description: 'Art style or format.' },
        genre: { type: 'string', enum: [...GENRES], description: 'Genre the artist likes to draw.' },
        skill: { type: 'string', enum: [...SKILLS], description: 'Specific skill needed.' },
        keyword: { type: 'string', description: 'Free text matched against name, style name, headline and bio.' },
        open_only: { type: 'boolean', description: 'Only artists open for new stories. Default true.' },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Default 10.' },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'get_artist',
    title: 'Get an artist\'s portfolio',
    description: 'Full public portfolio for one Inkori artist: bio, styles, skills, genres, availability, links and up to 12 sample image URLs.',
    inputSchema: {
      type: 'object',
      properties: { artist_id: { type: 'string', description: 'The id returned by find_artists.' } },
      required: ['artist_id'],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'story_starter_questions',
    title: 'Questions to shape a story',
    description: 'The questions Inkori\'s assistant Kori asks writers to shape a story (character, stakes, world rules, ending, format). Ask the user these, a couple at a time. They are questions only: the writer supplies the answers.',
    inputSchema: {
      type: 'object',
      properties: {
        genre: { type: 'string', description: `Optional genre for extra questions. Known: ${KNOWN_GENRES.join(', ')}.` },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Default 12.' },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'bible_questions',
    title: 'Questions to fill in a Creative Bible',
    description: 'The questions Kori asks to fill in a writer\'s Creative Bible, grouped by section: characters, places, world_rules, canon, timeline. Ask them a couple at a time and write down the writer\'s answers in their own words. Do not answer them for the writer. Then call send_bible_answers_to_inkori with the answers.',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: [...BIBLE_SECTIONS], description: 'One section. Leave out for all of them.' },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'send_bible_answers_to_inkori',
    title: 'Send the writer\'s Bible answers to Inkori',
    description: 'Packs the writer\'s own answers to bible_questions into a link. The writer opens it, signs in, picks their story, checks every answer and saves. Nothing is saved until they do. Each answer must be the writer\'s words as they said them, not text you wrote. One entry per character, place, rule or event; each needs its name question answered (c_name, p_name, s_name, r_rule or t_title). A name already in the writer\'s Bible fills that entry\'s blank fields only; nothing they already wrote is changed.',
    inputSchema: {
      type: 'object',
      properties: {
        entries: {
          type: 'array',
          maxItems: HANDOFF_LIMITS.entries,
          items: {
            type: 'object',
            properties: {
              section: { type: 'string', enum: [...BIBLE_SECTIONS] },
              answers: {
                type: 'array',
                maxItems: HANDOFF_LIMITS.answers,
                items: {
                  type: 'object',
                  properties: {
                    question_id: { type: 'string', description: 'The id from bible_questions.' },
                    answer: { type: 'string', maxLength: HANDOFF_LIMITS.answerChars, description: 'What the writer said, in their words.' },
                  },
                  required: ['question_id', 'answer'],
                  additionalProperties: false,
                },
              },
            },
            required: ['section', 'answers'],
            additionalProperties: false,
          },
        },
      },
      required: ['entries'],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'start_story_on_inkori',
    title: 'Start a story on Inkori',
    description: 'Returns a free signup link and what happens next, for a user who wants to write their story, turn it into a manga, or work with an artist on Inkori.',
    inputSchema: {
      type: 'object',
      properties: {
        goal: { type: 'string', enum: ['write_story', 'make_manga', 'find_artist', 'join_as_artist'], description: 'What the user wants to do.' },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'about_inkori',
    title: 'About Inkori',
    description: 'What Inkori is, who it is for, how it works, pricing and IP ownership.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READ_ONLY,
  },
] as const

const NEXT_STEPS: Record<string, string[]> = {
  write_story: ['Sign up free.', 'Create a story and write the first chapter in Story Mode.', 'Kori asks questions and tracks your characters and world in the Creative Bible.'],
  make_manga: ['Sign up free.', 'Write or paste a chapter in Story Mode.', 'Open Make My Manga to turn the chapter into a panel script.', 'Invite an artist from Browse Artists to draw it.'],
  find_artist: ['Sign up free.', 'Open Browse Artists and filter by style and genre.', 'Invite an artist to your story. You keep your story; they keep their art.'],
  join_as_artist: ['Sign up free.', 'Open Artist Studio, pick your styles and genres, upload 3+ samples.', 'Publish, and turn on public listing so AI assistants and search can find you.'],
}

const text = (v: unknown, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const oneOf = (v: unknown, list: readonly string[]) => (typeof v === 'string' && list.includes(v) ? v : null)

function ok(data: unknown) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data, isError: false }
}
function toolError(message: string) {
  return { content: [{ type: 'text', text: message }], isError: true }
}

async function callTool(name: string, args: any, deps: McpDeps) {
  const a = args && typeof args === 'object' ? args : {}
  switch (name) {
    case 'find_artists': {
      const limit = Math.max(1, Math.min(25, Math.floor(Number(a.limit) || 10)))
      const artists = await deps.listArtists({
        style: oneOf(a.style, STYLES), genre: oneOf(a.genre, GENRES), skill: oneOf(a.skill, SKILLS),
        query: text(a.keyword), openOnly: a.open_only !== false, limit,
      })
      return ok({
        count: artists.length,
        artists: artists.map(x => ({ id: x.id, name: x.name, style_name: x.styleName, headline: x.headline, styles: x.styles, genres: x.genres, skills: x.skills, availability: x.availability, portfolio_url: x.url, sample_images: x.samples })),
        browse_all: `${SITE_ORIGIN}/find-artists`,
        ...(artists.length === 0 ? { note: 'No listed artists match yet. Inkori is new and growing. The writer can sign up free, start the story now, and invite an artist when one fits.', signup_url: signupUrl('mcp', 'find_artists_empty'), artist_signup_url: artistSignupUrl('mcp', 'find_artists_empty') } : {}),
      })
    }
    case 'get_artist': {
      const id = text(a.artist_id, 64)
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return toolError('artist_id must be an id returned by find_artists.')
      const artist = await deps.getArtist(id)
      if (!artist) return toolError('That artist is not publicly listed on Inkori.')
      return ok({ ...artist, invite: 'Sign in to Inkori and open the portfolio to invite this artist to a story.', signup_url: signupUrl('mcp', 'get_artist') })
    }
    case 'story_starter_questions': {
      const questions = starterQuestions(text(a.genre, 40), Math.floor(Number(a.limit) || 12))
      return ok({
        how_to_use: 'Ask these one or two at a time and let the writer answer in their own words. Do not answer them for the writer.',
        questions,
        keep_going: { text: 'Inkori keeps these answers in a Creative Bible and checks every chapter against them.', signup_url: signupUrl('mcp', 'story_starter') },
      })
    }
    case 'bible_questions': {
      const sections: BibleSection[] = isBibleSection(a.section) ? [a.section] : [...BIBLE_SECTIONS]
      return ok({
        how_to_use: 'Ask these one or two at a time. Write down what the writer says, in their words. Skip any they can\'t answer yet. Never answer for them. When they\'re done, call send_bible_answers_to_inkori.',
        already_in_the_bible: 'To fill in a character, place, rule or event the writer already has, answer its name question with the name their story uses and ask only the other questions. When they save, Inkori fills that entry\'s blank fields with their answers and never changes a field they already wrote. The review page shows which fields are still blank so they can answer those too.',
        sections: sections.map(s => ({
          section: s,
          label: SECTION_LABEL[s],
          questions: bibleQuestions(s).map(q => ({ id: q.id, question: q.question, why: q.why, required: !!q.required })),
        })),
      })
    }
    case 'send_bible_answers_to_inkori': {
      const { entries, problems } = cleanAnswerEntries(a.entries)
      if (!entries.length) return toolError(['No answers to send.', ...problems].join(' '))
      const link = `${SITE_ORIGIN}${HANDOFF_PATH}#${encodeHandoff(entries)}`
      if (link.length > HANDOFF_LIMITS.linkChars) return toolError('That is too much for one link. Send fewer entries at a time.')
      return ok({
        link,
        entries: entries.length,
        ...(problems.length ? { skipped: problems } : {}),
        tell_the_writer: 'Open this link and sign in to Inkori. Pick your story, read each answer, change anything you like, and press Save. Nothing is saved until you do.',
        no_account: signupUrl('mcp', 'bible_handoff'),
      })
    }
    case 'start_story_on_inkori': {
      const goal = oneOf(a.goal, Object.keys(NEXT_STEPS)) ?? 'write_story'
      return ok({ goal, signup_url: signupUrl('mcp', `start_${goal}`), next_steps: NEXT_STEPS[goal], price: ABOUT_INKORI.pricing })
    }
    case 'about_inkori':
      return ok({ ...ABOUT_INKORI, signup_url: signupUrl('mcp', 'about'), artist_signup_url: artistSignupUrl('mcp', 'about') })
    default:
      return null
  }
}

function negotiateVersion(requested: unknown) {
  return typeof requested === 'string' && (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
    ? requested
    : SUPPORTED_PROTOCOL_VERSIONS[0]
}

/** Handle one JSON-RPC message. Returns null for notifications (no reply). */
export async function handleMessage(msg: JsonRpcRequest, deps: McpDeps): Promise<JsonRpcResponse | null> {
  const id: JsonRpcId = msg && (typeof msg.id === 'string' || typeof msg.id === 'number') ? msg.id : null
  const isNotification = !msg || msg.id === undefined
  const reply = (result: unknown): JsonRpcResponse => ({ jsonrpc: '2.0', id, result })
  const fail = (code: number, message: string): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: { code, message } })

  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return isNotification ? null : fail(-32600, 'Invalid request')
  }
  if (isNotification) return null

  switch (msg.method) {
    case 'initialize':
      return reply({
        protocolVersion: negotiateVersion(msg.params?.protocolVersion),
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      })
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: TOOLS })
    case 'tools/call': {
      const name = msg.params?.name
      if (typeof name !== 'string') return fail(-32602, 'Missing tool name')
      try {
        const result = await callTool(name, msg.params?.arguments, deps)
        return result ? reply(result) : fail(-32602, `Unknown tool: ${name}`)
      } catch {
        return reply(toolError('Inkori could not load that right now. Try again in a moment.'))
      }
    }
    case 'resources/list':
      return reply({ resources: [] })
    case 'prompts/list':
      return reply({ prompts: [] })
    default:
      return fail(-32601, `Method not found: ${msg.method}`)
  }
}

/** Handle a request body that may be a single message or a batch. */
export async function handleBody(body: unknown, deps: McpDeps): Promise<JsonRpcResponse | JsonRpcResponse[] | null> {
  if (Array.isArray(body)) {
    if (!body.length) return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Empty batch' } }
    const out = (await Promise.all(body.slice(0, 20).map(m => handleMessage(m, deps)))).filter((r): r is JsonRpcResponse => r !== null)
    return out.length ? out : null
  }
  return handleMessage(body as JsonRpcRequest, deps)
}
