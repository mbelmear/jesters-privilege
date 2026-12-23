# Architecture

How the Jester's Privilege site is built and how it works, for an engineer new to the repo. What the site does and why is in [`spec.md`](spec.md); the words it uses (Episode, Jester, Fool, Listen link, Transcript) are defined in [`../GLOSSARY.md`](../GLOSSARY.md). This guide maps the system and points into the deeper docs rather than repeating them.

## The shape of it

The site is a **static export**: Next.js renders every page to HTML at build time, and one Cloudflare Worker serves those files. Nothing renders on request. New Episodes reach the site because a GitHub Actions workflow checks the podcast feed every hour and rebuilds when something has changed ([ADR 0001](adr/0001-static-site-rebuilt-on-schedule.md)); the Worker starts that check ([ADR 0004](adr/0004-feed-check-started-by-cloudflare-cron.md)). The Worker's only jobs beyond serving files (the build manifest uncached) and starting the feed check are redirecting `www` and accepting listener Submissions.

```mermaid
flowchart LR
  subgraph Sources
    Spreaker[Spreaker RSS feed]
    Apple[Apple Podcasts lookup]
    Spotify[Spotify Web API]
    TB[(transcripts branch)]
    Claude[Claude API]
  end

  subgraph GitHub Actions
    Check[Feed check<br/>hourly]
    Build[Build<br/>snapshot + next build]
    Transcribe[Transcribe<br/>Whisper, then the Episode writer]
  end

  subgraph Cloudflare
    Worker[Cloudflare Worker]
    Assets[(Static files<br/>out/)]
    Email[Email Routing]
  end

  Spreaker --> Check
  Apple --> Check
  Spotify --> Check
  TB --> Check
  Spreaker --> Build
  Spreaker --> Transcribe
  Apple --> Build
  Spotify --> Build
  OpenLibrary[Open Library] -->|Book cards' covers| Build
  TB --> Build
  Claude -->|cleaned Transcript, Recap,<br/>Show notes, Chapters, Margin<br/>notes, Book cards| Transcribe
  ESV -->|checks each Scripture<br/>Margin note| Transcribe
  Transcribe -->|pushes .vtt and .json| TB
  Worker -->|hourly Cron Trigger| Check
  Check -->|rebuild=true| Build
  Check -->|new Episode deployed| Transcribe
  Check -->|reads /build-manifest.json| Worker
  Build -->|wrangler deploy| Assets
  Visitor((Visitor)) --> Worker
  Worker --> Assets
  Worker -->|POST /api/submit| Email
  Worker -->|GET /api/passage| ESV[ESV API]
  Email --> Gmail[Show's Gmail]
```

| Piece       | Technology                                                                         | Where                                            |
| ----------- | ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| Pages       | Next.js 16 (App Router, `output: "export"`), React 19, TypeScript, Tailwind CSS v4 | `src/app/`, `src/components/`                    |
| Hosting     | One Cloudflare Worker with static assets, custom domains                           | `wrangler.jsonc`, `src/worker/`                  |
| Content     | Typed content files, validated at build time                                       | `src/content/`, `src/lib/content.ts`             |
| Episodes    | The Spreaker RSS feed, read once per build                                         | `src/lib/feed.ts`, `src/lib/episode-feed.ts`     |
| Transcripts | whisper.cpp on GitHub's runners, saved to a `transcripts` branch                   | `.github/workflows/transcribe.yml`               |
| AI's text   | Claude, asked twice per Episode, saved to the same branch                          | `src/lib/episode-writer.ts`, `src/lib/claude.ts` |
| Submissions | The Worker's `POST /api/submit`, Turnstile, Cloudflare email binding               | `src/lib/submit.ts`, `src/worker/adapters.ts`    |
| Passages    | The Worker's `GET /api/passage`, the ESV API, Cloudflare's edge cache              | `src/lib/passage.ts`, `src/worker/adapters.ts`   |
| Analytics   | Cloudflare Web Analytics (cookieless), production builds only                      | `src/lib/analytics.ts`                           |
| CI/CD       | GitHub Actions, `wrangler`                                                         | `.github/workflows/`                             |

## From feed to live site

No one presses a button when an Episode comes out. The Jesters publish it on Spreaker, and within about 1¼ hours the site lists it, then its Transcript, Recap, Show notes, Chapters, Margin notes and Book cards once Whisper and Claude have made them ([ADR 0004](adr/0004-feed-check-started-by-cloudflare-cron.md)). Each arrow below is a step in the Worker (`scheduled` in `src/worker/index.ts`, on the hourly Cron Trigger in `wrangler.jsonc`'s `triggers`), `.github/workflows/deploy.yml` (the `feed-check`, `deploy` and `start-transcribe` jobs) or `.github/workflows/transcribe.yml` (its Transcribe step, which runs `scripts/transcribe.ts`, its Episode writer step, which runs `scripts/episode-writer.ts`, then Push to the transcripts branch and Start Deploy):

```mermaid
sequenceDiagram
  participant Spreaker as Spreaker feed
  participant Worker as Site Worker
  participant Deploy as Deploy
  participant Transcribe as Transcribe
  participant Branch as transcripts branch
  participant Site as Live site

  Note over Spreaker: The Jesters publish an Episode
  Worker->>Deploy: Hourly Cron Trigger starts a run with feed-check on<br/>("Feed check started by the Worker")
  Deploy->>Spreaker: Feed check reads the feed
  Deploy->>Site: and the live /build-manifest.json
  Note over Deploy: The newest Episode isn't live:<br/>rebuild and new-episode
  Deploy->>Site: Deploy to production ships the Episode
  Deploy->>Transcribe: Start Transcribe (from-feed-check)
  Transcribe->>Spreaker: Downloads the Episode's audio
  Note over Transcribe: With ANTHROPIC_API_KEY set,<br/>Claude cleans the Transcript and writes<br/>the Recap, the Show notes, the Chapters,<br/>the Book cards and the Margin notes,<br/>which the ESV API checks
  Transcribe->>Branch: Pushes the Episode's .vtt and .json
  Transcribe->>Deploy: Start Deploy (feed-check off)
  Deploy->>Branch: The build reads the Transcript and AI's text
  Deploy->>Site: Deploy to production ships them
  Note over Site: /build-manifest.json lists the Transcript
  Note over Deploy,Transcribe: Backstop: GitHub's own schedules, below
```

The first real one, on 2026-12-04, took 14:00 to 14:25 UTC: the Worker's feed check and deploy (run 47349313375), Transcribe (47349752413), and the Transcript's deploy (47353585019).

GitHub's own schedules are the backstop: Deploy's at 17 past every second hour, Transcribe's at 47 past. GitHub runs them when it can, not as often as their `cron` asks; in late November that was about twice a day ([`deploy.md`](deploy.md), Triggers). A scheduled Deploy checks the feed as the Worker's runs do, and also fails, opening an issue, when the Worker hasn't started a feed check for 3 hours, as when its token has expired (`checkFeedChecksStarted` in `src/lib/feed-check-start.ts`). The run Transcribe starts has the feed check off, so it always deploys and never starts Transcribe again.

A build runs `npm run build`, which is three steps:

1. **`npm run images`** (`scripts/images.ts`) makes every image the content shows in each width `next/image` may ask for, in AVIF and WebP, plus phone crops around each painting's focal point. A static export has no image server, so `next.config.ts` points `next/image` at these files through a custom loader (`src/lib/image-loader.ts`). Unchanged images are skipped.
2. **`npm run snapshot`** (`scripts/snapshot.ts`) asks the outside world everything the build needs, **once**: the feed, every Episode's Transcript and AI-written pieces, and each podcast app's lookup of the Episodes. It writes the answer to `.feed-snapshot.json`. Next renders pages in several worker processes, and a network read in each could succeed in one and fail in another, leaving pages that disagree with each other; reading one snapshot rules that out (`src/lib/episode-feed.ts`).
3. **`next build`** renders every page and the build manifest from the content files and the snapshot into `out/`.

Which feed a build reads is the `FEED` environment value (`src/lib/feed-source.ts`): `live` for the Spreaker feed, which deploys, a PR's first preview, the feed check, Transcribe and `npm run launch-check` read; `fixture` (the default) for `src/content/feed-fixture.xml`, so tests never depend on Spreaker, and for a PR's second preview; and `empty` for a feed with no Episodes. A production build that isn't reading the live feed fails.

**The Feed module** (`src/lib/feed.ts`) takes the raw feed text and returns validated Episodes or throws an error naming the Episode and the rule it broke: two full Episodes sharing a number, a full Episode without one, a missing required field. The Feed notes are sanitized to a small allowlist and lose the footer the Jesters end them with for podcast apps, from "Have questions" through the social links; Feed notes that don't end with that footer exactly are kept whole, and whatever looks the feed up afresh (`lookUp`: the snapshot, the feed check) logs the Episode's name (#355). They stand in for AI's Recap and Show notes where those are missing (The Episode writer, below). A feed that breaks a rule fails the build, and the last good deploy stays live.

**Episode addresses** come from the feed's episode number: `/episodes/1`, and `/episodes/bonus/<title-slug>` for unnumbered bonus and trailer Episodes ([ADR 0002](adr/0002-episode-urls-use-episode-number.md)).

**Episode Listen links** open an Episode in each podcast app (`src/lib/episode-listen-links.ts`, `src/lib/spotify-lookup.ts`). Apple's public lookup is matched on the feed GUID; Spotify's Web API on title and release day. Amazon Music and YouTube have no lookup, so their links open the show. A lookup that fails never fails the build: the Episode links to the show and the build log names it.

### The feed check

The feed check (`scripts/feed-check.ts`, logic in `src/lib/feed-check.ts`) builds the record a fresh build would publish and compares it with the live site's `/build-manifest.json` (`src/lib/build-manifest.ts`): the newest Episode's GUID, which Episodes each app lists, which Episodes have a Transcript, and a digest of each Episode's AI-written pieces, so a hand edit to one goes live too. Only when one differs does it rebuild and deploy, so one new Episode costs one deploy. [`deploy.md`](deploy.md) has every trigger and failure mode.

### Transcripts

Spreaker makes no Transcripts, so the site makes its own ([ADR 0003](adr/0003-site-makes-its-own-transcripts.md)). Transcribe takes the Episodes in their first week (`NEW_FOR_DAYS` in `src/lib/transcribe.ts`) with neither a feed-linked Transcript nor a saved one, transcribes each once with whisper.cpp, and saves it as `<episode-guid>.vtt` on the `transcripts` branch, which builds read. Transcribe's own schedule retries what a failed run missed, and the feed check catches any Transcript or piece a failed run or deploy left out. Because an Episode with a saved file is never transcribed again, a hand fix to its file sticks. An older Episode with nothing saved fails a run that the schedule or Deploy started rather than spend an hour of Whisper on it; a run started by hand remakes it ([`deploy.md`](deploy.md), Transcripts).

### The Episode writer

Claude writes six pieces of an Episode's page, and nobody reads them before they publish: the **cleaned Transcript**, the raw one with its misheard words and punctuation fixed, then in one call the **Recap**, the two or three sentences that open the page, the **Show notes**, three paragraphs on the Episode in the Jesters' voice, the **Chapters**, 4 to 8 titles that each open the Episode where a subject starts, the **Margin notes**, each a Bible reference, or the name of a book or person, beside the line of the Transcript where it's quoted or named, and in parentheses in the Show notes where they mention it, and the **Book cards**, one for each book the Feed notes link ([ADR 0006](adr/0006-ai-written-episode-text-publishes-unreviewed.md)). The Episode writer (`src/lib/episode-writer.ts`, run by `scripts/episode-writer.ts` as a step of the Transcribe workflow) takes each Episode that has a Transcript and lacks a piece, under Transcribe's first-week rule, and for each piece it lacks, the cleaned Transcript first:

1. **Asks** the model, which answers as JSON. The cleanup's prompt holds the raw Transcript's cues, each with its start time, and the names to spell (`SPELLINGS` in `src/lib/hard-names.ts`); the answer is each cue's start and its cleaned words. The other prompt holds the voice guide (`src/content/voice-guide.ts`), the Feed notes without their footer, and the cleaned Transcript with the same names but the Jesters' church, or the raw one without them when the cleanup failed its guard, or gave no answer three times; and each link the Show notes must keep. Each of its cues is given with its start time, for the Chapters to copy. The answer is a Recap, the names in it, the Show notes' paragraphs, each Chapter's start and title, each Scripture Margin note's start and reference, and each book or person Margin note's start, kind, name and link, if any (`namedNotes`), and each linked book's title, author and link (`books`). The call writes all five pieces even when one is already saved, and the saved one is kept. The model comes in as a function: `src/lib/claude.ts` is Claude, and names each job's model in one place (`JOBS`); tests pass a fake.
2. **Guards** the answer. A cleaned Transcript (`cleanupProblem` in `src/lib/transcript-cleanup.ts`) has the raw one's cues at the raw one's times, none of them empty or left without its words, and changes at most 10% of its words, ignoring case and punctuation; a word moved to another cue counts as changed. `npm run try-cleanup -- <raw.vtt> <cleaned.vtt>` shows what the guard makes of one. A Recap (`recapProblem` in `src/lib/recap-guard.ts`) has two or three finished sentences, 400 characters at most, no Jester but Michael, Dan and Aaron, no other name that the Feed notes and Transcript don't hold, and never the Jesters' church. The Recap's guard errs toward failing: any capitalized word counts as a name unless the Episode holds it or the guard lists it (`OWN_WORDS` anywhere, `OPENERS` where a sentence or quotation opens). `npm run try-recap -- <file>` shows what it makes of sample Recaps on the live Episodes. The Show notes (`showNotesProblem` in `src/lib/show-notes.ts`) hold every link of the Feed notes but the dropped ones, at its exact address, and no other; they have at most three paragraphs, a line break or a list item counting as a new one; and they spell out no web address the Feed notes don't (any with a path, or a bare domain with a common ending, either ending in lowercase: `ADDRESS`), or name the Jesters' church. `npm run try-show-notes -- <file>` shows what it makes of samples on the live Episodes. The Chapters (`chaptersProblem` in `src/lib/chapters.ts`) number 4 to 8, each starting exactly where a cue of the Transcript does and later than the one before, each title with words in it and none naming the Jesters' church. No code checks that a title fits what's said there: a visitor would hear something else under it, so a Jester reads the eval's titles before launch (#368). `npm run try-chapters -- <transcript.vtt> <file>` shows what it makes of samples, and the words each opens on. A Scripture Margin note (`checkScriptureNotes` in `src/lib/margin-notes.ts`) is kept only when the passage route takes its reference (`parseReference` in `src/lib/passage.ts`), it starts exactly where a cue does, the ESV API, asked with `ESV_API_KEY` (`esvLookup` in `src/worker/adapters.ts`), gives exactly the verses it names (`isWhatWasAsked`), and within 45 seconds of its cue (`NEAR_SECONDS`) the reference is said aloud, its book then its chapter then any first verse, or 6 of the passage's words are said in a row (`QUOTED_WORDS`). Each other note is left out, and the log says why; the piece fails only when the ESV API can't answer or there's no key. The passage's text is compared in code and goes nowhere else: not to the model, which is asked before it, nor into a file or the log. The Jesters' church can't be in a Scripture note, which holds only a reference. A book or person note (`checkNamedNotes` in `src/lib/margin-notes.ts`) holds only a name and, when the Feed notes give one, a link; it is kept only when it starts exactly where a cue does, the Feed notes or the Transcript within 45 seconds of its cue say its name word for word (a possessive "'s" aside), it doesn't name the Jesters' church, and its link, if any, is one the Show notes keep (`keptLinks`). Its guard can't tell a theologian from someone's child of the same name, nor a short title from a fuller one the Feed notes hold, which only the prompt forbids. A note in the Show notes is a `<span data-note>` the model writes beside the words it explains (`sanitizeShowNotes` in `src/lib/feed.ts` lets nothing else of it through); the Show notes' guard reads the model's own first, so a link in one that the Feed notes don't hold fails them, then `withConfirmedNotes` (`src/lib/show-notes.ts`) rewrites each as the kept Transcript note it repeats, or takes it out when there's none or it sits in a link, and the guard reads them again. The kept notes are the saved ones when only the Show notes are being tried again; when the Margin notes themselves failed, the model's spans stay as written for a later try's notes to match, and a build leaves them out until then. A note whose own `link` the Feed notes don't hold is left out by its guard, so it never reaches the Show notes. `npm run try-margin-notes -- <transcript.vtt> <file>` shows what the guard makes of samples, asking the ESV API with `ESV_API_KEY` set and otherwise only whether each reference is said aloud. A Book card (`checkBooks` in `src/lib/book-cards.ts`) is kept only when its link is one the Show notes keep, the Feed notes say its title word for word, its title isn't what another link says, and it doesn't name the Jesters' church; there is one for each link. An author neither the Feed notes nor the Transcript names is left off, and the card kept. It can't tell a shorter title from the fuller one the Feed notes hold ("Systematic Theology" for "Concise Systematic Theology"), which may be another book with another cover, nor whether a link opens that book, or any book, since a link's words are often just "here"; only the prompt forbids those. `npm run try-book-cards -- <transcript.vtt> <file>` shows what it makes of samples, and the cover each would get.
3. **Saves** it beside the raw Transcript, which the writer only reads: the cleaned Transcript as `<episode-guid>.cleaned.vtt`; the Recap, the Show notes, the Chapters, the Margin notes and the Book cards, or that a piece failed, why, and how many tries it has had, in `<episode-guid>.json` (`src/lib/episode-pieces.ts`). A written piece is never rewritten, so a hand edit sticks.
4. **Tries again** what failed, by an error, a refusal or its guard, on the next runs that take the Episode, up to 3 tries in all (`MAX_TRIES`). After the third it opens one GitHub issue naming the Episode, each piece given up and its last reason, and stops trying; the page keeps that piece's fallback. Of a piece's failures, only that one, or a piece that can't be saved, turns the run red ([`deploy.md`](deploy.md), Episode writer).

When the model gives no cleanup at all (an error, or it declines), the Episode's Recap, Show notes, Chapters, Margin notes and Book cards wait for the next run too, so they aren't written from misheard names; once the third try has failed, they are written from the raw Transcript.

The feed snapshot carries each Episode's cleaned Transcript in place of the raw one, saying which it is so the page's note on the Transcript can. It carries the saved pieces too, and the Episode feed turns them into each Episode's `opening`: the Recap, or an excerpt of the Feed notes when there is none. The Episode page, the Episode list, the latest-Episode panel and the page's descriptions for search and link previews all show that `opening`; the Episode page also says when AI wrote it. The page asks the feed for an Episode's Show notes too (`showNotes`): AI's, sanitized as the Feed notes are but for their Margin notes (`sanitizeShowNotes` in `src/lib/feed.ts`), each placed as the note of the Transcript it repeats (`placedNotes` in `src/lib/show-notes.ts`) and left out, the snapshot's log saying why, when there's none or it sits in a link, or the Feed notes without the links the site already shows (`withoutDroppedLinks` in `src/lib/show-notes.ts`, its list in `src/content/dropped-links.ts`). A dropped link with a line to itself goes with its words; one in a sentence leaves them. An Episode's Chapters come with its Transcript (`transcript`), which starts a paragraph at each so its title can head it. The feed holds them again to the Transcript the page shows (`fittingChapters` in `src/lib/episode-feed.ts`), since a hand edit can move one off its cue; ones that don't fit are left out, and the snapshot's log says why. Its Margin notes come with it too, a Scripture one with its passage's page on esv.org (`esvUrl`), and are held again to the cues, the passage route and, for a book or person note's link, a web address (`noteProblem` in `src/lib/margin-notes.ts`, by `fittingNotes`), one by one; the page sets each under the paragraph holding its cue. Its Book cards (`bookCards`) are held again only to a web address each, and one to a link (`fittingBooks` in `src/lib/book-cards.ts`).

`npm run snapshot` also finds each Book card's cover (`findCovers` in `src/lib/book-covers.ts`) and saves it in `public/covers/`, so no page loads one from another site. An image in `src/content/book-covers/` named for the book's link wins; otherwise it asks Open Library, which needs no key, and takes a cover only when the title and an author closely match. A book with neither gets a card without a cover, and the log says how to add one. When Open Library fails, the build stops asking, says so once, and goes on. The feed check, which shows no covers, asks for none. Google Books isn't used: its terms limit keeping a cover past its cache time, and want its logo and link beside each one (#366).

The writer stays off until the secret `ANTHROPIC_API_KEY` is set, and never calls Claude on a pull request ([`deploy.md`](deploy.md), Episode writer).

### Adding an AI-written piece

Easy to miss, beyond the writer, the feed and the page:

- **The guard** refuses the Jesters' church (`neverNamed`, from `scripts/recap-rules.ts`) and gets a `try-` script of its own, listed in `docs/merging.md` and `CODING_STANDARDS.md`.
- **A hand edit** skips the guard, so the Episode feed checks again whatever an edit could break on the page, as `fittingChapters` does.
- **An Episode saved before the piece existed** gets it on the next run that takes the Episode, and keeps the pieces it has: test both.
- **Transcribe's `paths`** (`.github/workflows/transcribe.yml`) list the modules that guard and save the pieces. Add the new one's, or a PR that changes only that skips Transcribe's trial run.
- **The fixture** (`src/content/saved-transcripts/`) holds the piece for one Episode, so the fixture preview shows it, and leaves another Episode without, so its absence shows too.
- **The docs** that name each piece: `docs/spec.md`; in this file, the first two diagrams, the paragraph that opens "No one presses a button", and The Episode writer; and `docs/deploy.md`, Episode writer, with what a run logs and how to fix the piece by hand. Wording the piece makes false goes in `tests/unit/retired-claims.test.ts`.
- **A sample** goes to a Jester before the first review: one written by hand as the prompt asks, through the guard, as a PR comment (`docs/merging.md`, Before review: a sample of AI writing). #364 posted its after review.
- **The launch (#368)** has a Jester read the piece, for whatever only the prompt forbids: comment on #368 with what to read it for and the `try-` command that shows it.

### Transcripts on the page

The Transcript module (`src/lib/transcript.ts`) groups WebVTT cues into timestamped paragraphs. The full text is always in the HTML for search engines; tapping a timestamp seeks the player.

## Serving

`wrangler.jsonc` configures one Worker, `jesters-privilege`, with `out/` as its static assets and `run_worker_first` on, so every request reaches `src/worker/index.ts` first:

- `www.jestersprivilegepodcast.com/<path>` answers with a 301 to the apex.
- `POST /api/submit` goes to the Submit handler.
- `GET /api/passage` goes to the Passage handler.
- Its Cron Trigger (`triggers` in `wrangler.jsonc`, production only) calls `scheduled` every hour, which starts Deploy's feed check through GitHub's API (`src/lib/feed-check-start.ts`, [`deploy.md`](deploy.md), Triggers).
- Everything else is served from `out/`, with the themed 404 page for a missing path; `/build-manifest.json` with `Cache-Control: no-store`, so no cache keeps a previous deploy's copy ([`deploy.md`](deploy.md), #346).

**Submit** (`src/lib/submit.ts`) validates the Submission, drops honeypot hits silently, verifies the Cloudflare Turnstile token server-side, and sends one email to the show's Gmail through the Worker's `send_email` binding. Nothing is stored. The Turnstile verifier and the email sender are injected (`src/worker/adapters.ts`), so the handler is tested without Cloudflare. The request and response shapes are in [`deploy.md`](deploy.md), Submit endpoint.

**Passage** (`src/lib/passage.ts`) answers with the ESV's text of one Bible reference, for the passage panel a Scripture Margin note opens in the Transcript or the Show notes (`src/components/passage-panel.tsx`), which fetches it on a visitor's first tap and shows Crossway's markup only as far as `src/lib/passage-html.ts` lets it: a passage's own elements, and links only to esv.org. When the endpoint gives no passage, the panel offers only the link to the passage on esv.org. It refuses anything not shaped like a reference, asks the ESV API with the Worker's key, checks the passage that came back is the one asked for, and keeps the answer at the edge for an hour. The ESV API and the cache are injected too. Its answers are in [`deploy.md`](deploy.md), Passage endpoint.

## Inside the app

```
src/
  app/          Pages (one folder per address), the root layout, Open Graph cards,
                sitemap, robots, the build manifest, and the style guide
  components/   Site components; ui/ holds the restyled shadcn/ui primitives
  content/      Every word and link a visitor reads, as typed content files
  lib/          Logic: pure functions with I/O injected, tested in tests/unit/lib
  worker/       The Cloudflare Worker and its adapters
  fonts/        Self-hosted subsets of the three typefaces
scripts/        Build steps, workflow entry points, and developer tools
tests/
  unit/         Jest + React Testing Library + jest-axe
  e2e/          Playwright against the built site
docs/           Spec, ADRs, deploy, testing, and this guide
```

**Layers.** Pages in `src/app/` only arrange components. Components render what they're given and hard-code no copy. Logic lives in `src/lib/` as pure functions whose clock, network, audio element, email sender and Turnstile verifier come in as parameters, so tests pass fakes. Scripts in `scripts/` are thin: what a script decides lives in `src/lib/`. Outside data (the feed, WebVTT, the Submit body, `localStorage`) enters as `unknown` and is narrowed by a validator at that boundary ([`CODING_STANDARDS.md`](../CODING_STANDARDS.md)).

**Content.** Every sentence a visitor reads is in `src/content/`, typed by `src/lib/content.ts` and validated when the build loads it (`src/content/index.ts`). Copy still awaiting the Jesters' words is marked `draft: true`: previews show a DRAFT ribbon on pages that use it, and `npm run launch-check` fails while any would go live. A Jester changes a bio, a link, or a Fool's story by editing one content file.

**The player.** The player lives in the root layout, so audio keeps playing across client-side navigation. One player store (`src/lib/player.ts`) owns playback: the current Episode, position, speed, and finished Episodes. Archive rows, Episode pages, the Transcript and the player bar send it commands and render its state. It drives the browser only through thin adapters for the `<audio>` element, the Media Session API (lock-screen controls) and `localStorage` (`src/lib/player-browser.ts`), so it is tested against fakes.

The store is in one of four modes (`PlayerState` in `src/lib/player.ts`). Commands come from the site; events come back from the `<audio>` element through its adapter (`onAudio`):

```mermaid
stateDiagram-v2
  [*] --> empty
  empty --> playing: play(episode)
  empty --> paused: load(episode, at), from a Moment link
  paused --> playing: resume, toggle or play, or the audio plays
  failed --> playing: resume, toggle or play reloads the audio there
  playing --> paused: the audio pauses or ends, or the browser refuses to play
  playing --> failed: the audio errors, or can't be played
  paused --> failed: the audio errors
  playing --> empty: close
  paused --> empty: close
  failed --> empty: close

  state playing {
    state "buffering: false" as running
    state "buffering: true" as waiting
    [*] --> running
    running --> waiting: the audio waits for the network
    waiting --> running: the audio plays on
  }

  note right of empty
    resumeOffer: the Episode last played on this device,
    if partly heard, until an Episode is loaded
  end note
```

From any mode, `play` loads another Episode and plays it from the start, or from `at`, and `load` loads one paused. A pause, an error, a seek and `close` save the position on this device, and while playing it is saved each time it moves `SAVE_EVERY_SECONDS` (5), so a return to the site offers to resume it (`resumeOffer`, once it is `RESUME_MIN_SECONDS`, 10, in). An Episode heard to the end joins `finished` with no position saved, and playing it again starts it over. One opened from a Moment link saves nothing until it plays.

**Design system.** Colors, fonts, radii, shadows and motion presets are design tokens in `src/app/globals.css`, redefined once for dark mode; lint rejects literal colors anywhere in `src/`. The theme follows the system setting, with a toggle, and is applied before first paint. Three typefaces (Gloock, Source Serif 4, Barlow Semi Condensed) are self-hosted as split subsets so most pages fetch only the small half (`scripts/fonts.ts`). Motion respects reduced motion. `/styleguide` shows every token and component in light and dark.

**Sharing and search.** Each page has its own title, description and canonical URL (`src/lib/seo.ts`), with a sitemap, robots file, JSON-LD for the series and each Episode, and Open Graph cards drawn at build time (`src/app/cards/[...card]/route.ts`).

## How changes ship

```mermaid
flowchart LR
  Ticket[GitHub issue] --> WT[Worktree + branch]
  WT --> PR[Pull request]
  PR --> CI[CI: Jest, build,<br/>Playwright, Lighthouse,<br/>workflow lint]
  PR --> Preview[Two preview URLs<br/>pr-N and pr-N-fixture<br/>on workers.dev]
  PR --> Review[Code review]
  Review -->|review-passed| Gate[PR gate status]
  CI --> Merge{Merge button}
  Gate --> Merge
  Preview -->|visual PRs| Jester[Jester approval]
  Jester --> Merge
  Merge -->|squash| Main[main]
  Main --> Deploy[Deploy to production<br/>+ smoke check]
```

Every change is a ticket on GitHub Issues, built test-first in its own git worktree and branch ([`../AGENTS.md`](../AGENTS.md)). A pull request runs the following; one that changes only `docs/**` or top-level Markdown skips the build, Playwright and Lighthouse, and gets no preview:

- **CI** (`.github/workflows/ci.yml`): format, lint, typecheck and Jest; the static build; Playwright on Chromium and WebKit at phone and desktop sizes, with axe scans, against both the fixture and an empty feed; a Lighthouse CI mobile performance budget; and actionlint, zizmor and shellcheck on the workflows and scripts. Firefox runs nightly.
- **Two previews** (`deploy.yml`): the PR's build reading the live feed, and one reading the fixture, whose made-up Episodes have what the live ones don't yet, such as a Recap. Each is uploaded as a preview version of the Worker at its own URL, and both are posted on the PR.
- **The PR gate** (`.github/workflows/pr-gate.yml`): a required status that stays red until the PR's head has a passed review recorded by an account with write access. It runs main's copy of its code, never the PR's, so a PR can't rewrite its own gate.

`main`'s ruleset requires a pull request, squash merges, every CI check and the PR gate, with no bypass. A visual PR also waits for a Jester's approval on the preview. A push to `main` deploys to production and runs a smoke check against the live site (`scripts/smoke-check.sh`), and tags the commit with its version, which every PR bumps, as a GitHub Release ([`deploy.md`](deploy.md), Versions). After the merge, the Merge audit workflow checks the review really happened, and Conflict watch flags waiting visual PRs that no longer merge cleanly. How each test layer runs: [`testing.md`](testing.md); the full merge procedure: [`merging.md`](merging.md).

When a feed check, a production deploy, Deploy's Start Transcribe, or Nightly fails, a workflow opens an issue naming the failure, or comments on the one still open (`deploy-report.yml`, `nightly.yml`). The next passing feed check closes its own issue; the others are closed by hand, a failed deploy's or Nightly's once a run passes again and Start Transcribe's once Transcribe has run.

## Where to read next

The README's [Documentation](../README.md#documentation) table maps every doc; [`testing.md`](testing.md) has the full CI procedure this guide summarizes, and [`merging.md`](merging.md) the merge procedure.
