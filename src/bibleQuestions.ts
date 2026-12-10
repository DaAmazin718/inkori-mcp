// Creative Bible help for AI assistants (MCP tools bible_questions and
// send_bible_answers_to_inkori), and the import that saves the answers.
//
// Doctrine: Kori asks, you write. Everything here is questions, or the
// writer's own answers moved into the right Bible field. Nothing is generated.
// The assistant asks the questions and passes back what the writer said; the
// writer then opens Inkori, reads every answer, edits if they like, and saves.
//
// How answers reach the Bible without the MCP server needing sign-in: the
// answers ride in the link's #fragment (browsers never send it to a server),
// and the signed-in writer reviews and saves them on Inkori's /bible-import
// page. decodeHandoff and draftFromAnswers are what that page and its save
// route use to read the link and map each answer to a Bible field.
//
// Pure and client-safe: no network, no database.

import type { BibleKind } from './types'

export const BIBLE_SECTIONS = ['characters', 'places', 'world_rules', 'canon', 'timeline'] as const
export type BibleSection = typeof BIBLE_SECTIONS[number]
export const isBibleSection = (v: unknown): v is BibleSection => (BIBLE_SECTIONS as readonly unknown[]).includes(v)

export const SECTION_KIND: Record<BibleSection, BibleKind> = {
  characters: 'character',
  places: 'location',
  world_rules: 'system',
  canon: 'canon_fact',
  timeline: 'timeline',
}

export const SECTION_LABEL: Record<BibleSection, string> = {
  characters: 'Character',
  places: 'Place',
  world_rules: 'World rule or power system',
  canon: 'Canon fact',
  timeline: 'Timeline event',
}

export type BibleQuestion = {
  id: string
  section: BibleSection
  question: string
  why: string
  /** The Bible field the writer's answer fills. */
  field: string
  /** Prefix when several answers share one field, e.g. "Wants". */
  label?: string
  /** The entry can't be saved without this answer. */
  required?: boolean
}

const Q = (section: BibleSection, rows: Omit<BibleQuestion, 'section'>[]): BibleQuestion[] => rows.map(r => ({ ...r, section }))

export const BIBLE_QUESTIONS: BibleQuestion[] = [
  ...Q('characters', [
    { id: 'c_name', field: 'name', required: true, question: 'What is this character\'s name, or what do people call them?', why: 'Every Bible entry starts with a name the story uses.' },
    { id: 'c_role', field: 'role', question: 'What part do they play in the story: lead, rival, mentor, or something else?', why: 'Their role tells Kori which scenes they should carry.' },
    { id: 'c_want', field: 'backstory', label: 'Wants', question: 'What do they want badly enough to act on it?', why: 'A want that drives action moves a serialized story.' },
    { id: 'c_belief', field: 'backstory', label: 'Believes', question: 'What do they believe about themselves that turns out to be wrong?', why: 'The gap between belief and truth is the arc.' },
    { id: 'c_before', field: 'backstory', label: 'Before the story', question: 'What happened to them before the story starts that still drives them?', why: 'Backstory is canon. Pin it down so chapters don\'t contradict it.' },
    { id: 'c_look', field: 'appearance_notes', question: 'What is the one thing about how they look that an artist must always get right?', why: 'Artists need one detail that never changes.' },
    { id: 'c_traits', field: 'personality_traits', question: 'What three words would someone who knows them well use to describe them?', why: 'Short traits help Kori flag lines that feel out of character.' },
    { id: 'c_age', field: 'age', question: 'How old are they when the story starts?', why: 'Age is easy to contradict across chapters.' },
    { id: 'c_pronouns', field: 'pronouns', question: 'What pronouns do they use?', why: 'Keeps every chapter and every artist consistent.' },
    { id: 'c_species', field: 'species', question: 'Are they human? If not, what are they?', why: 'Matters for the world rules and for the art.' },
  ]),
  ...Q('places', [
    { id: 'p_name', field: 'name', required: true, question: 'What is this place called?', why: 'A named place can be checked against every chapter.' },
    { id: 'p_first', field: 'description', question: 'What does someone notice first when they walk in?', why: 'One strong detail sells a place better than a full description.' },
    { id: 'p_matter', field: 'significance', question: 'Why does this place matter to your story? What happens here?', why: 'Places earn their spot by what they do to the characters.' },
  ]),
  ...Q('world_rules', [
    { id: 's_name', field: 'name', required: true, question: 'What do you call this power, technology or system?', why: 'Naming it makes it a rule Kori can hold you to.' },
    { id: 's_type', field: 'type', question: 'Is it magic, technology, a power system, a social order, something supernatural, an economy, or something else?', why: 'Sorts it in the Bible.' },
    { id: 's_how', field: 'description', question: 'How does it work, in plain words?', why: 'If you can say it simply, readers can follow it.' },
    { id: 's_cost', field: 'rules', label: 'Limits', question: 'What does it cost to use, and what can it never do?', why: 'Rules with costs create tension and keep canon consistent.' },
    { id: 's_who', field: 'rules', label: 'Who', question: 'Who gets to use it, and who decides?', why: 'Access to power is where most conflict comes from.' },
  ]),
  ...Q('canon', [
    { id: 'r_rule', field: 'rule', required: true, question: 'What is one thing that is always true in your story, that no chapter is allowed to break?', why: 'Canon Guard checks every new chapter against these.' },
    { id: 'r_about', field: 'category', question: 'Is that about a character, the world, or the plot?', why: 'Sorts the fact in the Bible.' },
  ]),
  ...Q('timeline', [
    { id: 't_title', field: 'title', required: true, question: 'What happened? Give it a short name.', why: 'A short name makes the event easy to find later.' },
    { id: 't_what', field: 'description', question: 'Tell me what happened, in a sentence or two.', why: 'Enough detail to catch a chapter that contradicts it.' },
    { id: 't_when', field: 'in_story_date', question: 'When does it happen in story time?', why: 'Order matters more than exact dates.' },
    { id: 't_kind', field: 'event_type', question: 'Is it backstory, an event that changes the world, a plot event, or a turning point for one character?', why: 'Sorts the event on the timeline.' },
  ]),
]

const BY_ID = new Map(BIBLE_QUESTIONS.map(q => [q.id, q]))

/** The questions for one section, or every section. Questions only, never answers. */
export function bibleQuestions(section?: string | null): BibleQuestion[] {
  return isBibleSection(section) ? BIBLE_QUESTIONS.filter(q => q.section === section) : BIBLE_QUESTIONS
}

// ── The writer's answers ─────────────────────────────────────────────

export const HANDOFF_LIMITS = { entries: 25, answers: 12, answerChars: 1500, linkChars: 24000 } as const

export type AnswerEntry = { section: BibleSection; answers: { question_id: string; answer: string }[] }

/**
 * Keep only well-formed answers to known questions in the right section.
 * Drops blanks and anything an entry can't be saved without.
 */
export function cleanAnswerEntries(raw: unknown): { entries: AnswerEntry[]; problems: string[] } {
  const problems: string[] = []
  const list = Array.isArray(raw) ? raw : []
  if (list.length > HANDOFF_LIMITS.entries) problems.push(`Send at most ${HANDOFF_LIMITS.entries} entries at a time.`)
  const entries: AnswerEntry[] = []
  list.slice(0, HANDOFF_LIMITS.entries).forEach((e: any, i) => {
    if (!e || typeof e !== 'object' || !isBibleSection(e.section)) { problems.push(`Entry ${i + 1}: unknown section.`); return }
    const answers: AnswerEntry['answers'] = []
    const seen = new Set<string>()
    for (const a of (Array.isArray(e.answers) ? e.answers : []).slice(0, HANDOFF_LIMITS.answers)) {
      const q = a && typeof a.question_id === 'string' ? BY_ID.get(a.question_id) : undefined
      const answer = a && typeof a.answer === 'string' ? a.answer.trim().slice(0, HANDOFF_LIMITS.answerChars) : ''
      if (!q || q.section !== e.section || !answer || seen.has(q.id)) continue
      seen.add(q.id)
      answers.push({ question_id: q.id, answer })
    }
    const missing = BIBLE_QUESTIONS.find(q => q.section === e.section && q.required && !seen.has(q.id))
    if (missing) { problems.push(`Entry ${i + 1}: needs an answer to ${missing.id} ("${missing.question}").`); return }
    entries.push({ section: e.section, answers })
  })
  return { entries, problems }
}

const pick = (answer: string, options: [RegExp, string][], fallback: string) =>
  options.find(([re]) => re.test(answer))?.[1] ?? fallback

const SYSTEM_TYPES: [RegExp, string][] = [
  [/magic|spell|sorcer|witch/i, 'Magic'], [/tech|machine|science|cyber/i, 'Technology'], [/power|ability|quirk|chakra|ki\b/i, 'Power'],
  [/social|caste|class|order|politic|law/i, 'Social'], [/supernatural|spirit|ghost|demon|god/i, 'Supernatural'], [/econom|money|trade|currency/i, 'Economy'],
]
const RULE_CATEGORIES: [RegExp, string][] = [[/character|person|people/i, 'character'], [/world|setting|place|magic|power/i, 'world'], [/plot|story|event/i, 'plot']]
const EVENT_TYPES: [RegExp, string][] = [[/back ?story|before/i, 'backstory'], [/world/i, 'world'], [/character|turning point|personal/i, 'character'], [/plot/i, 'plot']]

export type BibleDraft = { kind: BibleKind; name: string; payload: Record<string, unknown> }

/** Move each answer into its Bible field. Wording is the writer's; only labels and sorting are added. */
export function draftFromAnswers(entry: AnswerEntry): BibleDraft {
  const fields: Record<string, string[]> = {}
  for (const { question_id, answer } of entry.answers) {
    const q = BY_ID.get(question_id)
    if (!q || q.section !== entry.section) continue
    ;(fields[q.field] ??= []).push(q.label ? `${q.label}: ${answer}` : answer)
  }
  const one = (f: string) => (fields[f] ?? []).join('\n\n')
  const kind = SECTION_KIND[entry.section]
  const payload: Record<string, unknown> = {}
  for (const f of Object.keys(fields)) payload[f] = one(f)

  if (kind === 'character' && fields.personality_traits) {
    payload.personality_traits = one('personality_traits').split(/[,;\n]|\band\b/).map(s => s.trim()).filter(Boolean).slice(0, 8)
  }
  if (kind === 'system') payload.type = pick(one('type'), SYSTEM_TYPES, 'Other')
  if (kind === 'canon_fact') payload.category = pick(one('category'), RULE_CATEGORIES, 'custom')
  if (kind === 'timeline') payload.event_type = pick(one('event_type'), EVENT_TYPES, 'plot')

  const name = String(payload.name ?? payload.rule ?? payload.title ?? '')
  return { kind, name, payload }
}

// ── The link ─────────────────────────────────────────────────────────
// base64url of UTF-8 JSON, carried after "#" so it never reaches a server log.

export const HANDOFF_PATH = '/bible-import'

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  bytes.forEach(b => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
}

export function encodeHandoff(entries: AnswerEntry[]): string {
  return `v1.${toBase64Url(JSON.stringify({ entries }))}`
}

/** Read a handoff fragment back. Anything malformed gives no entries. */
export function decodeHandoff(fragment: string | null | undefined): AnswerEntry[] {
  const s = (fragment ?? '').replace(/^#/, '').trim()
  if (!s.startsWith('v1.') || s.length > HANDOFF_LIMITS.linkChars) return []
  try {
    return cleanAnswerEntries(JSON.parse(fromBase64Url(s.slice(3)))?.entries).entries
  } catch {
    return []
  }
}

export function questionFor(id: string): BibleQuestion | undefined {
  return BY_ID.get(id)
}
