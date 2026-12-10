// Shapes the server works with. Bring your own data source: the server only
// calls the two functions in McpDeps, so any database or API can sit behind it.

export type Availability = 'open' | 'closed'

/** One publicly listed artist. Only return artists who chose to be listed. */
export type PublicArtist = {
  id: string
  name: string
  /** The artist's own name for their style, e.g. "Ink-storm shonen". */
  styleName: string | null
  headline: string | null
  bio: string | null
  styles: string[]
  skills: string[]
  genres: string[]
  availability: Availability
  links: string[]
  url: string
  samples: string[]
  updatedAt: string | null
}

export type PublicArtistFilters = {
  style?: string | null
  genre?: string | null
  skill?: string | null
  openOnly?: boolean
  query?: string | null
  limit?: number
}

/** The kinds of Creative Bible entry an answer can become. */
export type BibleKind = 'character' | 'location' | 'system' | 'canon_fact' | 'timeline'
