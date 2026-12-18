// The Jesters' own church. A Transcript may say it, but nothing else a visitor
// reads names a church (the elders' request on #6), so each other AI-written
// piece's guard refuses it.
export const CHURCH = "Redeemer";

// Names Whisper would otherwise misspell (docs/spec.md, Transcripts).
export const HARD_NAMES = ["Stańczyk", "Triboulet", CHURCH, "Bozeman"];

// Names and terms the Episode writer is given to spell right: Whisper's, the
// glossary's own (GLOSSARY.md), and ones it has misheard on the show ("Van
// Teal" for Van Til, #357).
export const SPELLINGS = [
  ...HARD_NAMES,
  "Jester's Privilege",
  "Fools' Gallery",
  "Speak Freely",
  "Will Somers",
  "Henry VIII",
  "Van Til",
  "credobaptist",
];
