# Inkori MCP server

The [Model Context Protocol](https://modelcontextprotocol.io) server behind [Inkori](https://www.inkori.studio), a studio where writers turn stories into manga, novels or picture books and artists find stories to draw.

It lets AI assistants (Claude, ChatGPT, Cursor and others) find manga and comic artists, ask a writer the questions that shape a story, and help them fill in their Creative Bible.

**Kori asks, you write.** Nothing here generates story content. Every tool hands back questions, plain facts, or the writer's own answers. That rule is the point of the project.

## Use the hosted server

Add `https://www.inkori.studio/mcp` as a custom connector in Claude or ChatGPT. Streamable HTTP, no sign-in, read-only.

## Tools

| Tool | What it does |
|---|---|
| `find_artists` | Search publicly listed artists by style, genre, skill or keyword |
| `get_artist` | One artist's public portfolio |
| `story_starter_questions` | Questions that shape a story: character, stakes, world rules, ending, format |
| `bible_questions` | Questions for each Creative Bible section: characters, places, world rules, canon, timeline |
| `send_bible_answers_to_inkori` | Packs the writer's answers into a link they open in Inkori to review and save |
| `start_story_on_inkori` | A signup link and next steps |
| `about_inkori` | What Inkori is, pricing, who owns what |

### How Bible answers get saved without the server signing anyone in

`send_bible_answers_to_inkori` returns `https://www.inkori.studio/bible-import#v1.<data>`. The answers sit after the `#`, which browsers never send to a server, so they don't land in any log. The writer opens the link, signs in, picks a story, reads and edits every answer, and presses Save. Nothing reaches their Bible until they do. The format is base64url JSON; `encodeHandoff` and `decodeHandoff` in `src/bibleQuestions.ts` read and write it.

## Run it yourself

```ts
import { createMcpHandler } from 'inkori-mcp'

const handler = createMcpHandler({
  listArtists: async (filters) => [],   // your data source
  getArtist: async (id) => null,
})

// Next.js route handler, Cloudflare Worker, Deno, Bun or Node 18+
export const POST = handler, GET = handler, OPTIONS = handler
```

The server never talks to a database itself. It only calls the two functions you pass in, so it's easy to test and to point at any data source. Only return artists who chose to be listed publicly.

There's no rate limiting in this package. Put one in front of it (your host's firewall or edge middleware).

## Develop

```bash
npm install
npm test
npm run typecheck
```

## License

Apache-2.0. You can use, change and share the code. The license doesn't give you the Inkori or Kori names; see `NOTICE`.
