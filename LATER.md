# Later

Good ideas deliberately left out of v1.

- **The history story on Episode pages.** A Fool or a moment of church history tied to an Episode. Its Scripture passages and books are taken by #318's Margin notes and Book cards.
- **Instant episode updates.** If the podcast host supports a publish webhook, use it to trigger the deploy workflow so new Episodes appear within minutes rather than the hour the Worker's feed check can take (ADR 0004).
- **Narrow the feed-check schedule.** Once there's a fixed release day, run the Worker's hourly check only on that day and the next.
- **Scripture index.** Browse Episodes by the passages they cover (worth it at 15–20 Episodes), built from their Margin notes (#318).
- **The Jester's Library.** Books mentioned on the show and recommended reading, built from the Episodes' Book cards (#318).
- **Topics and series.** Browse the Episode archive by subject.
- **A link preview per Fool.** Each Fool is a section of the Gallery page, so a shared Fool shows the Gallery's card. A card of their own (their painting cropped to the focal point, with a placard strip) needs an address of their own, such as a page per Fool at `/gallery/<slug>`. Draw the card in `src/app/cards/[...card]/route.ts`, beside the Episode cards: Next can't place `opengraph-image` files under a catch-all route.
- **YouTube links to each Episode's video.** An Episode's YouTube link opens the show's channel for now. Matching videos to Episodes would need a YouTube API key and a rule for matching them.
- **Proofread Transcripts.** Review the Transcripts of key Episodes. #318's AI cleanup fixes most misheard words, so this is for what it misses.
- **Speaker labels in Transcripts.** Name who is speaking ("Michael:", "Dan:", "Aaron:"). Whisper's output has no speakers, and naming them from text alone would put words in a Jester's mouth; it likely needs a track per Jester from the recording, or speaker detection on the audio (#318).
- **The Court Scribe.** A chatbot (once "Ask the Court"): a listener asks a question, or what a term means, and gets an answer from the Transcripts and the Lexicon (#408), with Moment links, or sends it on to Speak Freely when the show hasn't answered it. Worth it at about 15 Episodes. Open on #318: whether a bot should answer theology in the show's name, what it says when the Jesters disagreed or joked, what is kept of a question, the monthly cost cap, and what a visitor sees past it.
- **Filter the Episode archive.** All, full or Bonus, once there are enough Episodes to need it (#408).
- **Find in this Episode.** A search box for a long Transcript. The browser's own search finds words once the Transcript is open (#408).
- **Affiliate links.** An Amazon Associates tag on Book cards' links. It needs an Associates account and a disclosure, and ads, sponsorships, or a site mainly there to sell things would make the site commercial under the ESV API's terms, which allow only non-commercial sites (ADR 0006).
- **Newsletter and merch.** Merch sold from the site could make it commercial under the ESV API's terms (ADR 0006).
- **Run CI on ubuntu-26.04.** Every job is pinned to `ubuntu-24.04` (#196). Move once Playwright ships WebKit for Ubuntu 26.04, in a PR whose Playwright jobs pass on it, and key `transcribe.yml`'s `whisper-cli` cache on `ImageOS` too: it keys on `runner.os` alone, as the browsers did.
- **A flaky-test history.** A script, or an option on `npm run ci-times`, listing each browser test that passed only on a retry across the last N CI runs, with the page it stalled on. Counting #324's flakes meant downloading 40 runs' full logs and searching them by hand. The flaky reporter's `Passed on a retry` warnings are annotations, which the API can serve without the logs.
- **Build main for a reproduction.** `npm run worktree` makes a ticket branch. Reproducing a flake on main (#322's triage) took a hand-made detached worktree in the scratchpad, with Node 24 found under `~/.nvm`. One line in `docs/testing.md` naming the way, or a `--detach` option, if this keeps coming up.
- **Three more names to spell.** Whisper misheard Glendive (Episode 4, though it got it right in Episode 2), Heiser (Michael Heiser, Episode 2) and Crutchfield (Episode 3), and the cleanup left them, so they were fixed by hand. Add them to `SPELLINGS` in `src/lib/hard-names.ts`. It is part of both prompts, and a prompt change needs a paid eval run, so make it with the next one.
- **No Margin note on a wrong guess at a name.** In Episode 2 someone offers "Alistair Begg" while Dan tries to recall someone else, and the writer noted Begg; its guard checks only that a name is said. One line in the writing prompt could forbid it. A prompt change needs a paid eval run, so make it with the next one.
