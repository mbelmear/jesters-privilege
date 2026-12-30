# The Episode writer

How AI writes six pieces of an Episode's page, what guards each one, and how to fix one by hand. Nobody reads a piece before it publishes ([ADR 0006](adr/0006-ai-written-episode-text-publishes-unreviewed.md)).

| Piece              | What it is                                                                                                                      | Saved as                                   | When it fails, the page shows                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------- |
| Cleaned Transcript | The raw one with its misheard words and punctuation fixed                                                                       | `<guid>.cleaned.vtt`; failed: `transcript` | The raw Transcript                              |
| Recap              | The two or three sentences that open the page                                                                                   | `recap`                                    | An excerpt of the Feed notes                    |
| Show notes         | A write-up of the Episode in the Jesters' voice, one to three paragraphs by its type and length                                 | `showNotes`                                | The Feed notes, less the links it shows already |
| Chapters           | Titles that each open the Episode where a subject starts, as many as it has, or none                                            | `chapters`                                 | None                                            |
| Margin notes       | Bible passages quoted, named or alluded to, books and people, beside the Transcript's line and in parentheses in the Show notes | `marginNotes`                              | None                                            |
| Book cards         | One for each book the Feed notes link                                                                                           | `bookCards`                                | None                                            |

All are on the `transcripts` branch, beside the raw `<guid>.vtt`, which the writer only reads. Every piece but the cleaned Transcript is a key of `<guid>.json` (`src/lib/episode-pieces.ts`). `<guid>` is the Episode's, percent-encoded (`cleanedFileName` in `src/lib/transcript.ts`, `piecesFileName` in `src/lib/episode-pieces.ts`).

## How a run goes

The writer (`src/lib/episode-writer.ts`, run by `scripts/episode-writer.ts`, `npm run episode-writer`) is a step of the Transcribe workflow, after its Transcribe step. It takes each Episode that has a Transcript and lacks a piece. A scheduled run, or one Deploy started, takes only Episodes in their first week (`NEW_FOR_DAYS`) and names any older ones left without; **Run workflow** takes any age. For each Episode:

1. **Asks** the model, which answers as JSON: first for the cleaned Transcript, then in one call for the other five. That call writes all five even when one is already saved, and the saved one is kept. The model comes in as a function: `src/lib/claude.ts` is Claude, and names each job's model in one place (`JOBS`); tests pass a fake. When Claude's safety check declines a request, the API asks another Claude model in its place (`fallbacks`).
2. **Guards** each piece in code (The pieces, below).
3. **Saves** each piece, or that it failed, why, and how many tries it has had. A written piece is never rewritten, so a hand edit sticks.
4. **Tries again** what failed, on later runs (Retries, below).

The workflow's push and Start Deploy then publish what was saved ([`deploy.md`](deploy.md), Transcripts).

**The cleanup's prompt** holds the raw Transcript's cues, each with its start time, the names to spell, and the Lexicon (`src/content/lexicon.ts`), whose mishearings and definitions help it tell what was said; the answer is each cue's start and its cleaned words. The names are the show's own (`SHOW_NAMES` in `src/lib/hard-names.ts`) and everyone's in `src/content/people.ts`; `scripts/writer-copy.ts` puts both together for a run and for the eval. A Transcript keeps American spelling, since the speakers are American.

**The other prompt** holds the voice guide (`src/content/voice-guide.ts`), the Feed notes without their footer, each link the Show notes must keep, the Lexicon, and the cleaned Transcript with the same names but the Jesters' church, each cue with its start time for the Chapters to copy. It asks for British spelling in everything, names and titles aside. It holds the raw Transcript, without those names, when the cleanup failed its guard or gave no answer three times. The answer is a Recap and the names in it, the Show notes' paragraphs, each Chapter's start and title, each Scripture Margin note's start and reference, each book or person Margin note's start, kind, name, a book's author, and link, if any (`namedNotes`), and each linked book's title, author and link (`books`).

**When the model gives no cleanup at all** (an error, or it declines), the other five wait for the next run too, so they aren't written from misheard names. Once the third try has failed, they are written from the raw Transcript.

## The switch

The switch is the repository secret `ANTHROPIC_API_KEY`. Without it each run logs one `::notice::` that the writer is off and calls nothing. `scripts/anthropic-key-wizard.sh` walks a human through making the key in a Claude Console workspace of its own, setting that workspace's monthly spend limit, and saving the secret; saving it turns the writer on. Run it again to renew the key (#402): it opens a ticket for the next expiry. `gh secret delete ANTHROPIC_API_KEY` turns it off. Only the writer's step gets the key, and a pull request's run gets none: it names the Episodes it would write for and never calls Claude, since every call costs money.

## Retries

A piece fails when Claude gives an error or declines, or when its guard refuses it. It is saved as `"status": "failed"` in the Episode's `.json`, with its last `reason` and its count of `tries`. The next runs that take the Episode try it again, up to 3 tries in all (`MAX_TRIES` in `src/lib/episode-writer.ts`), keeping every piece already written. An Episode past its first week keeps the tries it has left for a run started from **Run workflow**, so press it again for a failed piece of an older one; until then each run names that Episode.

**The failure issue.** When a piece fails its third try, the writer opens one issue titled "AI-written pieces failed for "<Episode>"", labelled `needs-triage`, listing each piece given up in that run with its last reason (`fileReport` in `scripts/failed-run.ts`, which comments on that Episode's issue if one is still open), and never tries that piece again. Fix the cause the reason names, then take the piece out of the file and press **Run workflow** on Transcribe for three more tries, or write it there yourself with `"status": "written"`, and close the issue. An outage, a bad key or a reached spend limit that lasts long enough gives up every piece of an Episode this way: the cleaned Transcript on the third run and, since they wait for it until then, the rest on the fifth. A piece you want the page to go without for good can be left as `{"status": "failed", "reason": "by hand", "tries": 3}`; one with no `tries` counts as tried once.

**The run's colour.** A failed piece turns the run red only when the writer opens an issue for it, can't open one, or can't save it; a piece falling back is a `::notice::`. A failed run still pushes what it saved, and the feed check publishes it. When the issue can't be opened, an `::error::` says so and each piece gets its last try back, so the next run tries it again and opens the issue then.

## Fixing a piece by hand

Edit it on the `transcripts` branch, as its section below says. No guard checks an edit, though a build leaves out what would break the page (On the page, below), and an edit that leaves the file invalid (JSON or WebVTT that doesn't read, or a misspelt key in the `.json`, such as `shownotes`) fails every feed check and deploy until it's mended, the error naming the file, and the key if that's the slip (`refuseUnknownKeys` in `src/lib/episode-pieces.ts`). The next feed check publishes it; **Run workflow** on Deploy publishes it at once.

**To have a piece written again**, take its key out of the Episode's `.json` (`{}` is fine when nothing else is in it), or delete the file for all five, and press **Run workflow** on Transcribe.

**To read the saved files**, `git fetch origin transcripts`, then `git ls-tree --name-only origin/transcripts` lists them and `git show "origin/transcripts:<file name>"` prints one. The `try-` scripts below read a file with what to try on one line, and some a Transcript from the branch; `try-cleanup` reads two Transcripts instead. `try-margin-notes` and `try-book-cards` need that file named as the branch names it, to find the Episode's Feed notes in the live feed.

## What a run logs

A `::notice::` says each piece saved, and each that failed, with the reason and which try it was. A note or card left out has one too, with why. Others that need explaining:

- **No cleaned Transcript written**, or **No Recap, Show notes, Chapters, Margin notes or Book cards written** (`::notice::`, naming those the Episode lacked): Claude declined, was unreachable, or the key or the spend limit stopped it. Each is saved as failed, a try gone.
- **Gave up on a piece and reported it in an issue** (`::error::`): its third try failed (Retries, above). The run fails.
- **Pieces left as they are** (`::warning::`): the Episode's `.json` can't be read, after a slip in a hand edit. Mend it; the writer never writes over one, and no build of the live feed passes until then.
- **No AI-written pieces, as the Transcript can't be used** (`::warning::`): the Episode's saved `.vtt` is invalid. Mend it too.
- **A piece that couldn't be saved** (`::error::`) fails the run.

A build names in its log each Episode without a Recap, Show notes, Chapters, Margin notes or Book cards, and each whose cleaned Transcript failed, and never fails for one. It also names each American spelling in a Recap, the Show notes or a Chapter's title, with the British one (`americanSpellingsIn` in `src/lib/episode-pieces.ts`): mend it by hand if you like, since no code does. A saved file that can't be read or is invalid does fail it ([`deploy.md`](deploy.md), Transcripts).

## The pieces

Every guard refuses the name of the Jesters' church (`neverNamed`) but two: the cleaned Transcript's, and the Scripture Margin notes', which hold only a reference.

### Cleaned Transcript

**Guard** (`cleanupProblem` in `src/lib/transcript-cleanup.ts`): it has the raw one's cues at the raw one's times, none of them empty or left without its words, and changes at most 10% of its words, ignoring case and punctuation; a word moved to another cue counts as changed.

**Try it:** `npm run try-cleanup -- <raw.vtt> <cleaned.vtt>` says what the guard makes of one, and lists each cue whose words it changed.

**By hand:** edit its words in the `.cleaned.vtt`, leaving the times. To go back to the raw one's words for good, copy the raw file over it, though the page's note will still say AI fixed them. To have it written again, delete it and press **Run workflow** on Transcribe; the other pieces stay as they are unless their file goes too.

**When it fails its guard,** it is saved as `transcript` in the Episode's `.json`, and the rest is written from the raw Transcript; a later try that passes doesn't write the rest again. Take `transcript` out of that file for three more tries, or save a `.cleaned.vtt` yourself.

### Recap

**Guard** (`recapProblem` in `src/lib/recap-guard.ts`): two or three finished sentences, 400 characters at most, no Jester but Michael, Dan and Aaron, and no other name that the Feed notes and Transcript don't hold. It errs toward failing: any capitalized word counts as a name unless the Episode holds it or the guard lists it (`OWN_WORDS` anywhere, `OPENERS` where a sentence or quotation opens).

**Try it:** `npm run try-recap -- <file>` runs sample Recaps against the live Episodes.

**By hand:** edit its `text`.

### Show notes

**Guard** (`showNotesProblem` in `src/lib/show-notes.ts`): they hold every link of the Feed notes but the dropped ones (`src/content/dropped-links.ts`), at its exact address, and no other; they have at most three paragraphs, or one for a Bonus Episode or trailer under 15 minutes (`mostParagraphs`), a line break or a list item counting as a new one; and they spell out no web address the Feed notes don't (any with a path, or a bare domain with a common ending, either ending in lowercase: `ADDRESS`).

**What only the prompt asks for** (`showNotesShape` in `src/lib/episode-writer.ts`): a full Episode gets three paragraphs, 200 to 300 words in all, on the question and why it matters, the meat of the discussion, and where the Jesters landed, with the King's Word and its passage; a short Bonus Episode or trailer gets one of 60 to 120 words; a longer one gets up to three. They never give a conclusion, an agreement or a King's Word the Episode doesn't have. The eval counts what it can of these.

**Their Margin notes** are `<span data-note>`s the model writes beside the words they explain (`sanitizeShowNotes` in `src/lib/feed.ts` lets nothing else of them through). The guard reads the Show notes twice:

1. As the model wrote them, so a link in a note that the Feed notes don't hold fails them.
2. After `withConfirmedNotes` (`src/lib/show-notes.ts`) rewrites each note as the kept Transcript note it repeats, or takes it out when there's none or it sits in a link.

The kept notes are the Margin notes piece the page will have: the saved one when it is written or given up, otherwise this run's. When that piece is a failed one, step 2 leaves the model's spans in the saved text, for a later try's notes to match if it has one; a build leaves out any with no note to match, so the second reading is without them.

**Try it:** `npm run try-show-notes -- <file>` runs samples against the live Episodes.

**By hand:** edit its `text`, which is HTML. A note is `<span data-note="scripture">Ephesians 2:8–9</span>`, `"book"` or `"person"` holding its name, beside the words it explains; a build shows only one that repeats a note of the Transcript and sits outside any link, and its log names any other, and why.

### Chapters

**Guard** (`chaptersProblem` in `src/lib/chapters.ts`): 20 at most (`MOST_CHAPTERS`), each starting exactly where a cue of the Transcript does and later than the one before, each title with words in it. None is a right answer for an Episode that never changes subject, and is saved as written. The page doesn't list a single one, which would repeat Play, but heads the Transcript with it. No code checks that a title fits what's said there: a visitor would hear something else under it, so a Jester reads the eval's titles.

**Try it:** `npm run try-chapters -- <transcript.vtt> <file>` says whether a list passes, and the words each Chapter opens on, given the Transcript the page shows.

**By hand:** edit a Chapter's `title`, or its `startSeconds`, which must be exactly where a cue of the Transcript starts, in seconds (`00:01:23.460` is 83.46). A build shows no Chapters, and its log says why, unless there are 20 or fewer, in order, each on a cue and with words in its title.

### Margin notes

**Scripture guard** (`checkScriptureNotes` in `src/lib/margin-notes.ts`). A note is kept only when:

- the passage route takes its reference (`parseReference` in `src/lib/passage.ts`);
- it starts exactly where a cue does;
- the ESV API, asked with `ESV_API_KEY` (`esvLookup` in `src/worker/adapters.ts`), gives exactly the verses it names (`isWhatWasAsked`); and
- within 45 seconds of its cue (`NEAR_SECONDS`) the reference is said aloud, its book then its chapter then any first verse; or 6 of the passage's words are said in a row (`QUOTED_WORDS`); or the passage is echoed (below).

**An echo** (`isEchoed` in `src/lib/allusions.ts`) lets in a passage someone paraphrases, quotes loosely, or credits to the wrong book: "my people perish for lack of knowledge" is Hosea 4:6. Within 15 words of speech, three distinctive words of the passage are said, which sit within 30 words of it; or two are said within three words of each other, not joined by "and" or "or", and either in the passage's own phrase ("lack of knowledge") or with one of them rare in Scripture ("a quiver full of arrows", `src/lib/scripture-words.ts`). Words common in Scripture, everyday words, and the faith's own ("grace", "repent", "marriage") aren't distinctive, so talk about a doctrine seldom brings in a verse, though it can where it uses a verse's own phrase. An echo counts only for a reference that names verses, never a whole chapter. It favours precision: an allusion with little of the passage's wording is left out. Two verses that share the words said ("lack of knowledge" is in Isaiah 5:13 too) both pass, so the choice between them is the model's.

The passage's text is compared in code and goes nowhere else: not to the model, which is asked before it, nor into a file or the log.

**Book and person guard** (`checkNamedNotes` in the same file). A note holds only a name, a book's author when a source names them, and, when the Feed notes give one, a link. It is kept only when it starts exactly where a cue does; the Feed notes, or the Transcript within 45 seconds of its cue, say its name word for word (a possessive "'s" aside); and its link, if any, is one the Show notes keep (`keptLinks`). It can't tell a theologian from someone's child of the same name, nor a short title from a fuller one the Feed notes hold, nor a name offered as a wrong guess at someone else's, which only the prompt forbids. An author neither the Feed notes nor the Transcript names is left off, and the note kept, as on a Book card; the page doesn't show an author yet (#425).

**One note refused is left out,** the log naming its reference or name, its cue's start and why, and the rest are saved. The piece fails only when the ESV API can't answer, or the step had no `ESV_API_KEY`, which it gets from the repository secret as the Passage endpoint does (pull requests get none).

**Try it:** `npm run try-margin-notes -- <transcript.vtt> <file>`. With `ESV_API_KEY` in its environment it asks the ESV API as the writer does, printing none of a passage's text; without it, it says only whether each reference is said aloud. No agent holds the key, so to try a list with it start the "Try the Margin notes guard" workflow (`.github/workflows/try-margin-notes.yml`): `gh workflow run try-margin-notes.yml -f episode=<Spreaker id> -f notes='<JSON list>'`, then `gh run watch` and `gh run view --log`. Michael approved that use of the key for any agent (2026-12-20), on main's code only, so start it with no `--ref` (the job skips another ref, unless that branch's copy of the workflow drops the check); its log is public and shows what the script prints.

**By hand:** edit a note's `reference` (Scripture), its `name` or `url` (a book or person), a book's `author`, or its `startSeconds`, or take it out of `notes`. A build leaves out, and its log names, any note not on a cue, with a reference the Passage endpoint refuses or a `url` that isn't an `http` or `https` address, or repeating another on its cue, but nothing asks the ESV again or reads a name's sources.

### Book cards

**Guard** (`checkBooks` in `src/lib/book-cards.ts`): a card is kept only when its link is one the Show notes keep and no other card has, the Feed notes say its title word for word, and its title isn't what only another link says. An author neither the Feed notes nor the Transcript names is left off, and the card kept. The log names each card or author left out, and why. It can't tell a shorter title from the fuller one the Feed notes hold ("Systematic Theology" for "Concise Systematic Theology"), which may be another book with another cover, nor whether a link opens that book, or any book, since a link's words are often just "here"; only the prompt forbids those.

**Try it:** `npm run try-book-cards -- <transcript.vtt> <file>` says what the guard makes of a list, and which cover Open Library has for each book.

**By hand:** edit a card's `title`, `author` or `url`, take the book out of `books`, or add one: `{"title": "Orthodoxy", "author": "G. K. Chesterton", "url": "https://www.gutenberg.org/ebooks/130"}` (`author` can be left out, or `null`). A build leaves out, and its log names, a card whose `url` isn't an `http` or `https` address or is another card's. The card opens `url` exactly as written.

**Covers.** `npm run snapshot` finds each card's cover (`findCovers` in `src/lib/book-covers.ts`) and saves it in `public/covers/`, so no page loads one from another site. An image in `src/content/book-covers/` named for the book's link wins; otherwise it asks Open Library, which needs no key, and takes a cover only when the title and an author closely match. A book with neither gets a card without a cover. When Open Library fails, the build stops asking, says so once, and goes on; run Deploy again later. The feed check, which shows no covers, asks for none. Google Books isn't used: its terms limit keeping a cover past its cache time, and want its logo and link beside each one (#366).

**To give a card a cover, or replace a wrong one,** add an image to `src/content/book-covers/` on `main`, named for the card's link. The build's log prints the name for each book without a cover ("No cover found for…"); for a wrong cover it's the end of the image's address on the page, `/covers/<name>.webp`, and the README in that folder says how to work it out. Changing a card's `url` changes the name its image needs, and the log names an image no card uses. An image that can't be read fails the build.

## What it cost, and what's live

Each Episode's log ends with what Claude's work on it cost and which models did it (`logSpent` in `src/lib/episode-writer.ts`), and a `::warning::` names a model that declined and the one tried in its place. Nothing else records either.

`npm run check-episodes` compares each live Episode page with what's saved for it: whether the site was built from the files as they are now, and whether the page shows every cue, piece and Margin note. Run it once the Deploy after a Transcribe run or a hand edit ends.

## On the page

The feed snapshot carries each Episode's cleaned Transcript in place of the raw one, saying which it is so the page's note on the Transcript can. It carries the other saved pieces too. A hand edit skips the guards, so the Episode feed (`src/lib/episode-feed.ts`) checks again what an edit could break; what doesn't fit is left out, and the snapshot's log says why.

- **The Recap**, or an excerpt of the Feed notes when there is none, is the Episode's `opening`. The Episode page, the Episode list, the latest-Episode panel and the page's descriptions for search and link previews all show it; the Episode page also says when AI wrote it.
- **The Show notes** (`showNotes`) are AI's, sanitized as the Feed notes are but for their Margin notes (`sanitizeShowNotes`), each placed as the note of the Transcript it repeats (`placedNotes` in `src/lib/show-notes.ts`). Without AI's, they are the Feed notes without the links the site already shows (`withoutDroppedLinks`): a dropped link with a line to itself goes with its words; one in a sentence leaves them.
- **The Chapters** come with the Transcript (`transcript`), which starts a paragraph at each so its title can head it. They are held again to the Transcript the page shows (`fittingChapters`), since a hand edit can move one off its cue.
- **The Margin notes** come with it too, a Scripture one with its passage's page on esv.org (`esvUrl`), and are held again one by one to the cues, the passage route and, for a book or person note's link, a web address (`noteProblem` in `src/lib/margin-notes.ts`, by `fittingNotes`). The page sets each under the paragraph holding its cue.
- **The Person cards** aren't AI's: a person note whose name `src/content/people.ts` knows shows their full name and opens their card (`personNamed` in `src/lib/people.ts`, by `fittingNotes`). Any other person note stays a plain name, and the snapshot's log names it ("names people without a Person card") with why, unless the file says that Episode means someone else; no build fails for one.
- **The Book cards** (`bookCards`) are held again only to a web address each, and one to a link (`fittingBooks` in `src/lib/book-cards.ts`).

## Person cards and the Lexicon

Two content files people keep by hand, on `main`, by pull request.

**To add a person** to `src/content/people.ts`: their full `name`; in `aliases`, each other name a note may use ("Luther"), leaving out a surname others share; `years`, or `null`; `about`, who they are and what they're known for, as `draft: true` until a Jester approves it; a `picture`, if there is one (below); and in `sources`, a page for every fact. Someone widely known for a controversy, or whose ministry ended in one, gets one sentence more: documented events, never rumour, and criticism credited to whoever makes it. For a living person, quote that sentence's source in the PR. The build log says who has no card yet.

**To add a picture**, find one on Wikimedia Commons whose page says it shows them. A photo on Wikipedia that isn't on Commons is there as fair use, so it can't be used, and one a Jester took or has leave to use needs a change to `PersonPicture` (`src/lib/people.ts`) first. Then:

1. Run `npm run add-person-picture -- "<File:… or its Commons page address>" <full-name>`, the name as `martin-luther`. It refuses a file under terms a card can't credit (`CC_LICENCES` lists the Creative Commons versions it can, and takes more), and one whose page leads to a file under another licence, public domain aside, which it may have been cut from, since a crop can't loosen its original's. It writes a copy ruled in tenths.
2. Read the head and shoulders off that copy and run it again with `--head x,y,height`: their centre, and how tall they are, as fractions. It saves `public/people/<full-name>.webp` at the card's one size and prints the person's `picture`.
3. Add that to the person, and finish it: `alt`, who it shows and how; and in `credit`, any words the page asks for, and what a bust or window is ("Roman copy of…"), so an artist's guess isn't taken for a likeness.

It can only check files the page links to, and says which it couldn't, so read the page too for a condition, or word that it was cropped from somewhere it doesn't name.

`tests/unit/content/people.test.ts` checks each file and its size, and lists who has none.

**When an Episode means someone else** by one of their names, add `meansSomeoneElse: [{ name: "Calvin", episode: "<the Episode's GUID>" }]` to the person, and that Episode's note stays a plain name. A name that fits two people stays plain in every Episode; `tests/unit/content/people.test.ts` fails on one until it is listed there, so it's a choice.

**To add a term** to the Lexicon, `src/content/lexicon.ts`: the `term`, its other `forms` ("post-mill"), the `mishearings` a raw Transcript has written for it, and a short `definition` of what those who hold it believe, not whether they're right. Michael or Dan approves a definition before it merges. The Lexicon is for the site's AI and on no page (`tests/e2e/lexicon.spec.ts` looks for it in the built site); both of the writer's prompts hold it whole, so a change to it changes them.

## The eval

`npm run writer-eval -- <model> [<model> …]` has each model named do both jobs on Episodes 1 to 3, and the writing alone for Episode 4 and Drive Time with Dan, through the writer's own prompts and guards, and scores them. Run it by hand before changing a job's model (`JOBS` in `src/lib/claude.ts`) or a prompt, never in CI. It saves nothing to the `transcripts` branch.

**It costs money.** It prints an estimate for each model and goes on only at a typed `yes`; with no keyboard, as under Claude Code or its `!` prefix, it stops at the estimate, so a Jester runs it in their own terminal. Check the prices in `src/lib/model-prices.ts` (`PRICES`) against Anthropic's first. It then asks for the key, hidden, and reads none from the environment: one exported in a terminal reaches every program started there, Claude Code included.

**Its key** is one of your own, not the repository's. Make it as the Workspace, Spend limit and Create key stages of `scripts/anthropic-key-wizard.sh` say, which describe the Console's screens, with these differences: a workspace named `Writer eval`, limited to about twice the estimate, which guesses at how long each model thinks; your own computer as where the code runs; and an expiry of a few days. Delete it after.

**What it's given** (`scripts/writer-eval-episodes.ts`): for the cleanup, each Transcript as Whisper made it, and for the writing the one Michael then corrected by hand, so no model's writing suffers for its cleanup. Nobody corrected Episode 4's or Drive Time's from the start, so those two are written from their cleaned Transcripts and no cleanup is scored on them. Both are read from the `transcripts` branch's history (`scripts/fetch.sh origin transcripts`).

**What it prints** is counts, and why a model gave no answer, safe to post:

- **Misheard fixed**: of the names and terms Whisper got wrong, how many are now right.
- **Um and uh kept**, **Like and you know kept**: the fillers left of those said. The guard passes a cleanup that drops them; the prompt forbids it.
- **Cues to read**: those with 4 words or more changed, where an invented sentence would be. A good fix of a badly misheard line lands here too.
- **Names not said**: names and Lexicon terms the prompt gives, put where nobody said them. Nobody says Stańczyk in these Episodes, so this is all the eval can check of that name.
- **Allusions found**: of the allusions listed in `scripts/writer-eval-episodes.ts`, how many got a Margin note on one of their verses.
- **King's Word named**: of the Episodes that close with one, how many Show notes name its passage, by its chapter at least (Episode 1's by its verse, John 3:30). One made up for an Episode without any is for the judge, and a reader, to find.
- **Show notes words** and **paragraphs**, Episode by Episode, and the **American spellings** left in what was written.
- **Judge's findings**: what another model, the same one for all, says the writing holds against the prompt's rules: an invented fact, quotation or verse, a verdict, a view nobody states, a wrong credit, a family name, someone's health. It can be wrong both ways, and it is the model that now does both jobs (Opus 5.6), so there it reads its own work: it points a reader at places and doesn't replace one. Its own cost is in the estimate, and on a line under the tables.

A line under the tables says when a model declined and another was tried in its place (`fallbackNote`): those scores aren't its own. Another says why a model gave no answer (`unansweredNote`), so its "failed" isn't read as bad writing.

**What it saves**, in `.writer-eval/<when>/`: the counts (`results.md`) and, in a folder for each model, a page for each Episode with every piece, what was refused and why, the judge's findings, and the cues to read; the pieces as JSON; and the cleaned Transcript when it passed. Read the Show notes against [the Episode 3 sample](https://github.com/mbelmear/jesters-privilege/pull/380#issuecomment-7850701261) and the Chapters against [the Episode 2 one](https://github.com/mbelmear/jesters-privilege/pull/382#issuecomment-7855985888), whose voice Michael approved. All but `results.md` can name the Jesters' families, so git ignores the folder: never commit or post those.

Scripture Margin notes are checked through the live site's Passage endpoint, so it needs no `ESV_API_KEY`.

## Adding an AI-written piece

Easy to miss, beyond the writer, the feed and the page:

- **The guard** refuses the Jesters' church (`neverNamed`, from `scripts/recap-rules.ts`) and gets a `try-` script of its own, listed in `docs/merging.md` and `CODING_STANDARDS.md`.
- **A piece checked against another** is tested with the other in each state a file can hold: missing, failed with a try left, given up, and written. It must use the one the page will have ("holds the Show notes to the Margin notes the page will have" in `tests/unit/lib/episode-writer.test.ts`).
- **A hand edit** skips the guard, so the Episode feed checks again whatever an edit could break on the page, as `fittingChapters` does.
- **An Episode saved before the piece existed** gets it on the next run that takes the Episode, and keeps the pieces it has: test both.
- **Its key** goes in `PIECE_KEYS` (`src/lib/episode-pieces.ts`), which the typecheck holds to `EpisodePieces`. A build of older code, such as a revert of the piece, fails on a file that already holds the new key, so take the key out of the files on the `transcripts` branch just before merging one, with no Transcribe run in between, which could write it again.
- **Transcribe's `paths`** (`.github/workflows/transcribe.yml`) list the modules that guard and save the pieces. Add the new one's, or a PR that changes only that skips Transcribe's trial run.
- **The fixture** (`src/content/saved-transcripts/`) holds the piece for one Episode, so the fixture preview shows it, and leaves another Episode without, so its absence shows too.
- **The docs** that name each piece: this file, with what a run logs and how to fix the piece by hand; `docs/spec.md`; and in `docs/architecture.md`, the first two diagrams, the paragraph that opens "No one presses a button", and The Episode writer. Wording the piece makes false goes in `tests/unit/retired-claims.test.ts`.
- **A sample** goes to a Jester before the first review: one written by hand as the prompt asks, through the guard, as a PR comment (`docs/merging.md`, Before review: a sample of AI writing).
- **The eval** (above) prints the piece in `piecesToRead`, and its judge knows what the prompt forbids it (`FINDINGS`, in `src/lib/writer-eval.ts`).
- **A Jester reads the eval's samples of it** before it merges, for whatever only the prompt forbids: say in the PR what to read it for, and the `try-` command that shows it.
