import type { EpisodePage } from "@/lib/content";

// The Episode page's interface words. Its title, Show notes, date, and length
// come from the Episode feed (feed.ts).
export const episodePage = {
  episode: "Episode",
  bonus: "Bonus",
  trailer: "Trailer",
  units: { hours: "hr", minutes: "min" },
  aiNote: {
    text: "AI wrote this from the Episode. The folly in it is all ours.",
    draft: true,
  },
  chapters: "Chapters",
  showNotes: "Show notes",
  bookCards: {
    title: "Books",
    coverOf: "Cover of",
    noCover: {
      text: "No cover to judge it by. You'll have to read it.",
      draft: true,
    },
    openLibrary: {
      href: "https://openlibrary.org",
      label: { text: "Covers from Open Library", draft: true },
    },
  },
  transcript: {
    title: "Transcript",
    // Quoted in docs/spec.md.
    expand: "Read the full transcript",
    playFrom: "Play from",
    machineNote: {
      text: "A machine wrote this down while we talked. It's fast, it's free, and it has never once heard of Stańczyk. If it got something wrong, tell us on Speak Freely and we'll set it straight. Tap any timestamp to hear that moment.",
    },
    cleanedNote: {
      text: "A machine wrote this down while we talked, then AI fixed the names and the punctuation. It has now heard of Stańczyk. Every foolish word is still ours. If it got something wrong, tell us on Speak Freely and we'll set it straight. Tap any timestamp to hear that moment.",
      draft: true,
    },
    scripture: "Scripture",
    book: "Book",
    person: "Person",
    passage: {
      close: "Close",
      loading: { text: "Fetching the passage from the ESV…", draft: true },
      failed: {
        text: "The passage wouldn't come to us just now. It's waiting for you on esv.org, chapter and verse.",
        draft: true,
      },
      link: { text: "Read it in context on esv.org", draft: true },
    },
  },
  sequence: {
    label: "More Episodes",
    previous: "Previous Episode",
    next: "Next Episode",
  },
  share: {
    button: "Share",
    copied: {
      text: "Link copied. Paste it anywhere to share this Episode: the more who laugh, the more who listen.",
    },
    failed: {
      text: "Your browser wouldn't copy the link, so do it the old-fashioned way: copy this page's address to share it.",
    },
  },
  moment: {
    shareFrom: { text: "Share from", draft: true },
    shareText: { text: "Listen from", draft: true },
    playFrom: { text: "Play from", draft: true },
    bad: {
      text: "That moment isn't in this Episode, so it plays from the start.",
      draft: true,
    },
  },
} as const satisfies EpisodePage;
