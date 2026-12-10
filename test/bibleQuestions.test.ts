import { describe, expect, it } from 'vitest'
import {
  BIBLE_QUESTIONS, BIBLE_SECTIONS, bibleQuestions, cleanAnswerEntries, decodeHandoff, draftFromAnswers, encodeHandoff,
} from '../src/bibleQuestions'

// Kori asks, you write: the Bible help hands out questions and moves the
// writer's own answers into Bible fields. Nothing is generated.
describe('bible questions', () => {
  it('every section has a required name question and every question is a question', () => {
    for (const s of BIBLE_SECTIONS) expect(bibleQuestions(s).some(q => q.required)).toBe(true)
    for (const q of BIBLE_QUESTIONS) expect(q.question.trim().endsWith('?') || q.question.trim().endsWith('.')).toBe(true)
    expect(new Set(BIBLE_QUESTIONS.map(q => q.id)).size).toBe(BIBLE_QUESTIONS.length)
    expect(bibleQuestions('nope')).toHaveLength(BIBLE_QUESTIONS.length)
  })

  it('keeps only known answers in the right section and drops entries with no name', () => {
    const { entries, problems } = cleanAnswerEntries([
      { section: 'characters', answers: [{ question_id: 'c_name', answer: ' Mira ' }, { question_id: 'p_name', answer: 'wrong section' }, { question_id: 'c_role', answer: '' }, { question_id: 'c_name', answer: 'dupe' }] },
      { section: 'places', answers: [{ question_id: 'p_first', answer: 'Smells like tape' }] },
      { section: 'made_up', answers: [] },
    ])
    expect(entries).toEqual([{ section: 'characters', answers: [{ question_id: 'c_name', answer: 'Mira' }] }])
    expect(problems).toHaveLength(2)
  })

  it('moves answers into Bible fields without changing the words', () => {
    const c = draftFromAnswers({ section: 'characters', answers: [
      { question_id: 'c_name', answer: 'Aya' },
      { question_id: 'c_want', answer: 'To win the tournament' },
      { question_id: 'c_before', answer: 'Lost her brother' },
      { question_id: 'c_traits', answer: 'stubborn, loud and loyal' },
      { question_id: 'c_age', answer: '17' },
    ] })
    expect(c).toEqual({ kind: 'character', name: 'Aya', payload: {
      name: 'Aya', backstory: 'Wants: To win the tournament\n\nBefore the story: Lost her brother',
      personality_traits: ['stubborn', 'loud', 'loyal'], age: '17',
    } })

    expect(draftFromAnswers({ section: 'world_rules', answers: [{ question_id: 's_name', answer: 'Stormcall' }, { question_id: 's_type', answer: 'a power you earn' }] }).payload.type).toBe('Power')
    expect(draftFromAnswers({ section: 'canon', answers: [{ question_id: 'r_rule', answer: 'Nobody comes back from the Gate' }] }).payload)
      .toEqual({ rule: 'Nobody comes back from the Gate', category: 'custom' })
    expect(draftFromAnswers({ section: 'timeline', answers: [{ question_id: 't_title', answer: 'The fire' }, { question_id: 't_kind', answer: 'backstory' }] }).payload.event_type).toBe('backstory')
  })

  it('round-trips through the link fragment, unicode included, and rejects junk', () => {
    const entries = [{ section: 'places' as const, answers: [{ question_id: 'p_name', answer: 'Ōsaka gym “Rook’s”' }] }]
    const frag = encodeHandoff(entries)
    expect(frag.startsWith('v1.')).toBe(true)
    expect(frag).not.toMatch(/[+/=]/)
    expect(decodeHandoff(`#${frag}`)).toEqual(entries)
    expect(decodeHandoff('#v1.not-json')).toEqual([])
    expect(decodeHandoff('#v2.abc')).toEqual([])
    expect(decodeHandoff(null)).toEqual([])
  })
})
