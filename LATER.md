# Later

Good ideas deliberately left out of v1.

- **Site-only extras on Episode pages.** Scripture passages, the history story, books mentioned: content that lives on the site but not in the Show notes.
- **Instant episode updates.** If the podcast host supports a publish webhook, use it to trigger the deploy workflow so new Episodes appear within minutes rather than the hour the Worker's feed check can take (ADR 0004).
- **Narrow the feed-check schedule.** Once there's a fixed release day, run the Worker's hourly check only on that day and the next.
- **Scripture index.** Browse Episodes by the passages they cover (worth it at 15–20 Episodes).
- **The Jester's Library.** Books mentioned on the show and recommended reading.
- **Topics and series.** Browse the Episode archive by subject.
- **A link preview per Fool.** Each Fool is a section of the Gallery page, so a shared Fool shows the Gallery's card. A card of their own (their painting cropped to the focal point, with a placard strip) needs an address of their own, such as a page per Fool at `/gallery/<slug>`. Draw the card in `src/app/cards/[...card]/route.ts`, beside the Episode cards: Next can't place `opengraph-image` files under a catch-all route.
- **YouTube links to each Episode's video.** An Episode's YouTube link opens the show's channel for now. Matching videos to Episodes would need a YouTube API key and a rule for matching them.
- **Proofread Transcripts.** Review the machine Transcripts of key Episodes.
- **Newsletter and merch.**
- **Run CI on ubuntu-26.04.** Every job is pinned to `ubuntu-24.04` (#196). Move once Playwright ships WebKit for Ubuntu 26.04, in a PR whose Playwright jobs pass on it, and key `transcribe.yml`'s `whisper-cli` cache on `ImageOS` too: it keys on `runner.os` alone, as the browsers did.
- **A flaky-test history.** A script, or an option on `npm run ci-times`, listing each browser test that passed only on a retry across the last N CI runs, with the page it stalled on. Counting #324's flakes meant downloading 40 runs' full logs and searching them by hand. The flaky reporter's `Passed on a retry` warnings are annotations, which the API can serve without the logs.
- **Build main for a reproduction.** `npm run worktree` makes a ticket branch. Reproducing a flake on main (#322's triage) took a hand-made detached worktree in the scratchpad, with Node 24 found under `~/.nvm`. One line in `docs/testing.md` naming the way, or a `--detach` option, if this keeps coming up.
