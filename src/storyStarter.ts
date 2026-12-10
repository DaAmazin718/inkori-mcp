// What Inkori tells AI assistants (MCP tools, llms.txt) about itself, and the
// Kori-style questions an assistant can ask a storyteller.
//
// Doctrine: Kori asks questions and guards canon. It never writes the story.
// Everything here is questions or plain facts about the product, never story
// content, so an assistant relaying it can't put words in the writer's mouth.

export const SITE_ORIGIN = 'https://www.inkori.studio'

export type AgentChannel = 'mcp' | 'llms_txt' | 'directory'

function taggedUrl(path: string, channel: AgentChannel, campaign: string) {
  const u = new URL(path, SITE_ORIGIN)
  u.searchParams.set('utm_source', 'ai_assistant')
  u.searchParams.set('utm_medium', channel)
  u.searchParams.set('utm_campaign', campaign.replace(/[^a-z0-9_-]/gi, '_').slice(0, 40) || 'unknown')
  return u.toString()
}

/** Writer signup link tagged so analytics can attribute AI-assistant traffic. */
export function signupUrl(channel: AgentChannel, campaign: string) {
  return taggedUrl('/auth/signup', channel, campaign)
}

/** Artist signup link (/join/artist, lands in Artist Studio), tagged the same way. */
export function artistSignupUrl(channel: AgentChannel, campaign: string) {
  return taggedUrl('/join/artist', channel, campaign)
}

export const ABOUT_INKORI = {
  name: 'Inkori',
  url: SITE_ORIGIN,
  oneLine: 'Inkori is a studio for writers who want to turn their story into a manga, novel or picture book, and for the artists who draw it.',
  forWho: [
    'Writers with a story who can\'t draw (yet) and want to make it a manga or comic.',
    'Manga and comic artists who want to find stories to draw.',
  ],
  howItWorks: [
    'Story Mode: the writer writes chapters. Kori, the built-in assistant, asks questions that surface gaps and checks continuity. Kori doesn’t make up your story: it fills in your Creative Bible from what you’ve already written, and nothing goes in until you keep it.',
    'Creative Bible: characters, places and rules of the world, kept in one place and checked against new chapters (Canon Guard).',
    'Make My Manga: turns a finished chapter into a panel script and hands it to an artist.',
    'Artists: artists publish portfolios with their style, genres and availability. Writers invite an artist to their story; both keep ownership of their own work.',
  ],
  pricing: 'Free to start. Paid plans: Creator $15/month, Studio $39/month.',
  ownership: 'Writers keep their IP. Artists keep theirs. Inkori does not generate story content or art for you.',
} as const

export type StarterQuestion = { topic: string; question: string; why: string }

const CORE: StarterQuestion[] = [
  { topic: 'Spark', question: 'What is the one scene you can already see clearly, even if nothing else is figured out?', why: 'Most stories start from one image. Build outward from it.' },
  { topic: 'Character', question: 'Who is this story about, and what do they want badly enough to act on it in chapter one?', why: 'A want that drives action is what moves a serialized story.' },
  { topic: 'Character', question: 'What does that character believe about themselves that turns out to be wrong?', why: 'The gap between belief and truth is the arc.' },
  { topic: 'Opposition', question: 'Who or what stands in the way, and why do they think they\'re right?', why: 'An opponent with a reason makes every fight mean something.' },
  { topic: 'World', question: 'What is one rule of your world that a reader wouldn\'t guess, and what does it cost to break it?', why: 'Rules with costs create tension and keep canon consistent.' },
  { topic: 'Stakes', question: 'If your character fails, what do they lose that they can\'t get back?', why: 'Readers feel stakes, not explanations.' },
  { topic: 'Step into it', question: 'Put yourself in your main character\'s spot in that first scene. What would you actually do, and what would someone you know do instead?', why: 'Grounding a choice in real people makes it believable.' },
  { topic: 'Ending', question: 'Do you know the last image of the story? If not, how do you want a reader to feel when they close it?', why: 'Knowing the destination keeps chapters pointed somewhere.' },
  { topic: 'Format', question: 'Do you picture this as a manga (panels, pages, weekly episodes), a novel, or a picture book?', why: 'Format changes pacing. Inkori supports all three from the same story.' },
]

const BY_GENRE: Record<string, StarterQuestion[]> = {
  action: [
    { topic: 'Fights', question: 'What does your main character refuse to do in a fight, even when it would win?', why: 'Limits make fights about character, not just power.' },
    { topic: 'Power', question: 'Where does strength come from in your world, and who decides who gets it?', why: 'A power system is a canon rule. Pin it down early.' },
  ],
  romance: [
    { topic: 'Pull', question: 'What does each person see in the other that nobody else does?', why: 'Specific attraction reads truer than a generic spark.' },
    { topic: 'Wall', question: 'What keeps them apart that neither of them can just decide away?', why: 'The obstacle carries the middle of the story.' },
  ],
  horror: [
    { topic: 'Fear', question: 'What is your character most afraid of before anything supernatural happens?', why: 'The monster lands harder when it finds a fear that was already there.' },
  ],
  fantasy: [
    { topic: 'World', question: 'What does an ordinary person in your world worry about on a normal day?', why: 'Everyday life sells the world better than maps and history.' },
  ],
  mystery: [
    { topic: 'Truth', question: 'What actually happened, step by step, before your story starts?', why: 'You need the full truth before you can hide it fairly.' },
  ],
  comedy: [
    { topic: 'Flaw', question: 'What flaw does your main character keep tripping over, and do they ever notice?', why: 'Running jokes come from character, not setups.' },
  ],
  'sci-fi': [
    { topic: 'Change', question: 'What single technology or change makes your world different from ours, and who profits from it?', why: 'One clear change keeps the setting readable.' },
  ],
}

export const KNOWN_GENRES = Object.keys(BY_GENRE)

/** Questions for a storyteller, core first, then a few for their genre. Questions only, never answers. */
export function starterQuestions(genre?: string | null, limit = 12): StarterQuestion[] {
  const key = (genre ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-')
  const extra = BY_GENRE[key] ?? BY_GENRE[key.replace(/-/g, '')] ?? []
  return [...CORE, ...extra].slice(0, Math.max(1, Math.min(20, limit)))
}
