// The Jesters' own church. A Transcript may say it, but nothing else a visitor
// reads names a church (the elders' request on #6), so each other AI-written
// piece's guard refuses it.
export const CHURCH = "Redeemer";

// Names Whisper would otherwise misspell (docs/spec.md, Transcripts).
export const HARD_NAMES = ["Stańczyk", "Triboulet", CHURCH, "Bozeman"];

// The show's own names, for the Episode writer to spell right: Whisper's, the
// glossary's (GLOSSARY.md), and ones it has misheard on the show. It is also
// given the people behind the Person cards (src/content/people.ts) and the
// Lexicon (src/content/lexicon.ts).
export const SHOW_NAMES = [
  ...HARD_NAMES,
  "Jester's Privilege",
  "Fools' Gallery",
  "Speak Freely",
  "Will Somers",
  "Henry VIII",
  "Glendive",
  "Heiser",
  "Crutchfield",
];
