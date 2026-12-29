import type { EpisodePage } from "@/lib/content";

// The Episode page's interface words. Its title, Show notes, date, and length
// come from the Episode feed (feed.ts).
export const episodePage = {
  episode: "Episode",
  bonus: "Bonus",
  trailer: "Trailer",
  units: { hours: "hr", minutes: "min" },
  aiNote: {
    text: "AI wrote this. We only supplied the folly.",
  },
  aiNoteAgain: { text: "Also written by AI." },
  chapters: "Chapters",
  showNotes: "Show notes",
  bookCards: {
    title: "Books",
    coverOf: "Cover of",
    noCover: {
      text: "No cover to judge it by. You'll have to read it.",
    },
    openLibrary: {
      href: "https://openlibrary.org",
      label: { text: "Covers from Open Library" },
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
      text: "Typed by a machine, tidied by AI, foolish by us. Spot a mistake? Tell us on Speak Freely. Tap any timestamp to listen.",
    },
    scripture: "Scripture",
    book: "Book",
    person: "Person",
    passage: {
      close: "Close",
      loading: { text: "Fetching the passage from the ESV…" },
      failed: {
        text: "The passage wouldn't come to us just now. It's waiting for you on esv.org, chapter and verse.",
      },
      link: { text: "Read it in context on esv.org" },
    },
    personCard: {
      close: "Close",
      more: { text: "Read more at", draft: true },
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
