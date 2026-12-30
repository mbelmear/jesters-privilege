# AI-written Episode text publishes without a Jester's approval

Once #318 is built, each new Episode, and Episodes 1 to 3 once, will get a cleaned Transcript, a Recap, Show notes rewritten from the Feed notes in the Jesters' voice, Chapters, Margin notes, and Book cards, all written by AI and published with no one reading them first. Michael wants the site to run hands-off once this is built, so code stands in for the reviewer: each piece is checked against its source before it publishes, and a piece that fails is left out or falls back to its plain version, never published wrong. The Episode itself never waits on the model. This changes four things already on record:

- ADR 0003 turned down a paid API to avoid an account, a key, and a bill. This adds the Claude API, and a key for the ESV API (Book covers come from Open Library, which needs none: Google Books' terms ruled it out, #366), with a monthly spend limit set in the Anthropic console. Claude Opus 5.6 cleans Transcripts and writes the rest: about $3.30 a month for four Episodes, at what Episodes 1 to 3 cost in the eval of 2026-12-23 (#357), which ran Haiku, Sonnet, and Opus on both jobs. It fixed the most misheard names. Sonnet 5.6 wrote as accurately for $0.04 less an Episode, and Michael chose Opus.
- AGENTS.md holds every sentence a visitor reads as draft until a Jester approves it, and a launch check fails on draft content. AI-written Episode text is not Copy: it is never marked draft. The voice guide it follows, and the line telling visitors it was written by AI, are Copy and stay draft until a Jester approves them. AGENTS.md points here.
- Show notes are the Feed notes shown as-is. They become the AI's rewrite, and the Feed notes go out unchanged to every podcast app.
- The glossary names the new words now: Feed notes, Show notes as the rewrite, the AI-cleaned Transcript, Recap, Chapter, Margin note, and Book card. Until #318's build lands, the code's Show notes (`src/lib/feed.ts`, `src/lib/content.ts`, `src/content/episode-page.ts`) and `docs/architecture.md` and `docs/spec.md` still mean the Feed notes, and "machine Transcripts" (`src/lib/transcript.ts`, `docs/merging.md`) the uncleaned ones. The build renames them and retires "shown as-is" (`docs/merging.md`, Figures and retired claims). _(Built, and live on 2026-12-23: #357.)_

The AI points to what was said and never says what anyone meant: it adds no Scripture, quotation, verdict, or position that the Feed notes or Transcript don't hold. Code can check a Margin note's passage against the Transcript, but not a rewritten sentence, so that risk is accepted; deleting an Episode's saved output makes the next feed check write it again.

_(Since #423, 2026-12-29: a Scripture note may also point to a passage somebody plainly alludes to, once code finds enough of its distinctive words said together. It still adds no Scripture nobody used.)_

Scripture is the ESV's (docs/spec.md), and the ESV API's terms (api.esv.org, read 2026-12-14) shape the design: its text "may not be used, accessed, or processed by any artificial intelligence (AI) system", a site may store no more than 500 verses or half a book, each page showing its text links to www.esv.org, and the site must stay non-commercial. So the model only names references; plain code fetches the passage to check it, and a visitor's tap fetches it to show, through the Worker, which holds the key. Verse text is never stored in a page. Transcripts the model cleans can hold ESV wording a Jester read aloud; we read the term as about the API's text, and if Crossway disagrees, the quoted verses are blanked before the cleanup call.

## Considered Options

- **A Jester approves each Episode's text first**: safer, but puts a human back in the weekly loop that ADR 0003 took them out of.
- **Show the Feed notes as-is beside an AI Recap**: no rewrite risk, but the Feed notes carry the footer and the social links meant for podcast apps.
- **Save passage text at build**: no runtime request, but every Episode's passages would add up past the ESV's 500-verse storage limit.
- **Covers from Amazon**: it refused an automated request (2026-12-14).
