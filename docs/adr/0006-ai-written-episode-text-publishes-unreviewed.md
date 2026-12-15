# AI-written Episode text publishes without a Jester's approval

Each new Episode, and Episodes 1 to 3 once, gets a cleaned Transcript, a Recap, Show notes rewritten from the Feed notes in the Jesters' voice, Chapters, Margin notes, and Book cards, all written by AI and published with no one reading them first (#318). Michael wants the site to run hands-off once this is built, so code stands in for the reviewer: each piece is checked against its source before it publishes, and a piece that fails is left out or falls back to its plain version, never published wrong. The Episode itself never waits on the model. This changes three things already on record:

- ADR 0003 turned down a paid API to avoid an account, a key, and a bill. This adds the Claude API, and keys for Google Books and the ESV API, with a monthly spend limit set in the Anthropic console.
- AGENTS.md holds every sentence a visitor reads as draft until a Jester approves it, and a launch check fails on draft content. AI-written Episode text is not Copy: it is never marked draft. The voice guide it follows, and the line telling visitors it was written by AI, are Copy and stay draft until a Jester approves them.
- Show notes were the Feed notes shown as-is. They are now the AI's rewrite, and the Feed notes go out unchanged to every podcast app.

The AI points to what was said and never says what anyone meant: it adds no Scripture, quotation, verdict, or position that the Feed notes or Transcript don't hold. Code can check a Margin note's passage against the Transcript, but not a rewritten sentence, so that risk is accepted; deleting an Episode's saved output makes the next feed check write it again.

Scripture is the ESV's (docs/spec.md), and the ESV API's terms (api.esv.org, read 2026-12-14) shape the design: its text "may not be used, accessed, or processed by any artificial intelligence (AI) system", a site may store no more than 500 verses or half a book, each page showing its text links to www.esv.org, and the site must stay non-commercial. So the model only names references; plain code fetches the passage to check it, and a visitor's tap fetches it to show, through the Worker, which holds the key. Verse text is never stored in a page. Transcripts the model cleans can hold ESV wording a Jester read aloud; we read the term as about the API's text, and if Crossway disagrees, the quoted verses are blanked before the cleanup call.

## Considered Options

- **A Jester approves each Episode's text first**: safer, but puts a human back in the weekly loop that ADR 0003 took them out of.
- **Show the Feed notes as-is beside an AI Recap**: no rewrite risk, but the Feed notes carry the footer and the social links meant for podcast apps.
- **Haiku for everything**: about 5¢ a month, but the Recap and Show notes are where the voice shows, and the whole job costs about $2 a month on Sonnet for cleanup and Opus for writing.
- **Save passage text at build**: no runtime request, but passes the ESV's 500-verse storage limit somewhere around Episode 30 to 50.
- **Covers from Amazon**: it refuses automated requests, and its images are licensed only through its Associates program.
