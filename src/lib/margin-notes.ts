// The Margin notes (GLOSSARY.md): AI points at what a speaker quotes, names or
// alludes to, beside the cue where it's said. They publish with no one reading
// them first (ADR 0006), so a note that can't be confirmed is left out, not
// shown wrong. A Scripture note holds a Bible reference, whose passage the
// page's panel fetches from the Worker's passage route (src/lib/passage.ts); a
// book or person note holds the name said, with the Feed notes' link to it if
// they give one. A note only points: it holds the reference or the name, never
// words about what anyone meant.
import { textContent } from "domutils";
import { parseDocument } from "htmlparser2";
import { isEchoed } from "./allusions";
import {
  esvUrl,
  isWhatWasAsked,
  parseReference,
  type FoundPassage,
  type LookUpPassage,
  type Reference,
} from "./passage";
import type { PersonCard } from "./people";
import type { Cue } from "./transcript";

export type MarginNote = ScriptureMarginNote | NamedMarginNote;

export type ScriptureMarginNote = {
  kind: "scripture";
  // The start of the Transcript cue it sits beside.
  startSeconds: number;
  // In a form the passage route takes: "Ephesians 2:8–9".
  reference: string;
};

// The kinds of note that name what's mentioned, rather than cite it.
export const NAMED_KINDS = ["book", "person"] as const;
export type NamedKind = (typeof NAMED_KINDS)[number];

export type NamedMarginNote = {
  kind: NamedKind;
  startSeconds: number;
  // As the Feed notes or the Transcript write it: "Van Til".
  name: string;
  // Who wrote a book, as the Feed notes or the Transcript name them; left out
  // when neither does.
  author?: string;
  // A link the Feed notes keep (`keptLinks`, src/lib/show-notes.ts); left
  // out when they give none.
  url?: string;
};

// A Scripture Margin note as the model answers it, `at` a cue's start.
export type ScriptureAnswer = { at: number; reference: string };

// A book or person Margin note as the model answers it.
export type NamedAnswer = {
  at: number;
  kind: NamedKind;
  name: string;
  // A book's, or null when neither source names one.
  author: string | null;
  link: string | null;
};

// A note as the page shows it.
export type ShownNote = ShownScriptureNote | ShownNamedNote;

// With its passage's page on esv.org, which the passage panel links to.
export type ShownScriptureNote = ScriptureMarginNote & {
  url: string;
};

// With its link, or null for none, and, for a person src/content/people.ts
// knows, their Person card, which the note opens in place of its link.
export type ShownNamedNote = ShownBookNote | ShownPersonNote;
type ShownBookNote = ShownName & { kind: "book" };
export type ShownPersonNote = ShownName & {
  kind: "person";
  card?: PersonCard;
};
type ShownName = Omit<NamedMarginNote, "kind" | "author" | "url"> & {
  url: string | null;
};

// What the guard made of the model's Scripture notes: those it keeps, as
// they're saved, and those it leaves out.
export type CheckedNotes = {
  kept: ScriptureMarginNote[];
  dropped: DroppedNote[];
};

// A note the guard left out, and why.
export type DroppedNote = ScriptureAnswer & { reason: string };
export type DroppedName = NamedAnswer & { reason: string };

// Every kind of note, as the Show notes' markup names it.
export const MARGIN_NOTE_KINDS = ["scripture", ...NAMED_KINDS] as const;

export const isNamedKind = (kind: unknown): kind is NamedKind =>
  NAMED_KINDS.some((named) => named === kind);

// The book and person notes the model gave, or null when `value` isn't a
// list of them.
export function namedNotesAnswered(value: unknown): NamedAnswer[] | null {
  if (!Array.isArray(value)) return null;
  const notes: NamedAnswer[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const held = new Map<string, unknown>(Object.entries(item));
    const at = held.get("at");
    const kind = held.get("kind");
    const name = held.get("name");
    const author = held.get("author") ?? "";
    const link = held.get("link");
    if (
      typeof at !== "number" ||
      !isNamedKind(kind) ||
      typeof name !== "string" ||
      typeof author !== "string" ||
      (typeof link !== "string" && link !== null)
    ) {
      return null;
    }
    notes.push({
      at,
      kind,
      name: name.trim(),
      author: (kind === "book" && author.trim()) || null,
      link: link?.trim() || null,
    });
  }
  return notes;
}

// The notes the model gave, or null when `value` isn't a list of them.
export function scriptureNotesAnswered(
  value: unknown
): ScriptureAnswer[] | null {
  if (!Array.isArray(value)) return null;
  const notes: ScriptureAnswer[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const held = new Map<string, unknown>(Object.entries(item));
    const at = held.get("at");
    const reference = held.get("reference");
    if (typeof at !== "number" || typeof reference !== "string") return null;
    notes.push({ at, reference: reference.trim() });
  }
  return notes;
}

// What a note points at, as a log line names it: its reference or name.
export const noteName = (note: MarginNote | ShownNote) =>
  note.kind === "scripture" ? note.reference : note.name;

// What makes two notes the same, wherever they sit: a passage, however its
// dashes are written, or a book or person by name, whatever its case.
export const noteKey = (
  note: Pick<MarginNote, "kind"> & ({ reference: string } | { name: string })
) =>
  "reference" in note
    ? `${note.kind} ${esvUrl(note.reference)}`
    : `${note.kind} ${words(note.name).join(" ")}`;

// What tells a note apart from the rest of an Episode's: where it sits, and
// what it points at.
export const noteIdentity = (note: MarginNote | ShownNote) =>
  `${note.startSeconds} ${noteKey(note)}`;

// The notes as they're saved, or null when `value` isn't a list of them.
export function marginNotesSaved(value: unknown): MarginNote[] | null {
  if (!Array.isArray(value)) return null;
  const notes: MarginNote[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const held = new Map<string, unknown>(Object.entries(item));
    const kind = held.get("kind");
    const startSeconds = held.get("startSeconds");
    if (typeof startSeconds !== "number") return null;
    if (kind === "scripture") {
      const reference = held.get("reference");
      if (typeof reference !== "string") return null;
      notes.push({ kind, startSeconds, reference: reference.trim() });
      continue;
    }
    const name = held.get("name");
    const author = held.get("author") ?? "";
    const url = held.get("url");
    if (
      !isNamedKind(kind) ||
      typeof name !== "string" ||
      name.trim() === "" ||
      typeof author !== "string" ||
      (author !== "" && kind !== "book") ||
      (url !== undefined && typeof url !== "string")
    ) {
      return null;
    }
    notes.push({
      kind,
      startSeconds,
      name: name.trim(),
      ...(author.trim() !== "" && { author: author.trim() }),
      ...(url !== undefined && { url }),
    });
  }
  return notes;
}

// What the guard made of the model's book and person notes.
export type CheckedNames = {
  kept: NamedMarginNote[];
  dropped: DroppedName[];
  // Kept, but without an author neither source names.
  unauthored: { at: number; name: string; author: string }[];
};

// What a book or person note is checked against.
export type NameSources = {
  // The Feed notes as text (`feedNotesText`, src/lib/feed.ts).
  feedNotes: string;
  // The addresses of the links the Feed notes keep.
  links: readonly string[];
  // Names no note may hold, though an Episode may say them.
  neverNamed: readonly string[];
};

// Each book and person note checked against its sources: a note is kept only
// when it sits at the start of a cue, the Feed notes or the Transcript within
// NEAR_SECONDS of it say its name, word for word, it doesn't name the Jesters'
// church, and any link it gives is one the Feed notes keep. So a note never
// adds a source the Episode didn't mention. A book whose author neither the
// Feed notes nor the Transcript names is kept without them.
export function checkNamedNotes(
  answers: readonly NamedAnswer[],
  cues: readonly Pick<Cue, "startSeconds" | "text">[],
  { feedNotes, links, neverNamed }: NameSources
): CheckedNames {
  const kept: NamedMarginNote[] = [];
  const dropped: DroppedName[] = [];
  const unauthored: CheckedNames["unauthored"] = [];
  const transcript = cues.map(({ text }) => text).join(" ");
  for (const answer of answers) {
    const { at, kind, name, author, link } = answer;
    const named = words(name);
    const banned = neverNamed.find((never) =>
      [name, author ?? ""].some((text) => holds(words(text), words(never)))
    );
    const reason =
      cueProblem(at, cues) ??
      (named.length === 0
        ? "it names nothing"
        : banned !== undefined
          ? `it names "${banned}"`
          : !holds(words(feedNotes), named) &&
              !holds(words(nearText(cues, at)), named)
            ? `neither the Feed notes nor the Transcript near it name ${name}`
            : link !== null && !links.includes(link)
              ? `the Feed notes don't hold its link, ${link}`
              : null);
    if (reason !== null) {
      dropped.push({ ...answer, reason });
      continue;
    }
    const confirmed =
      author !== null && isAuthorNamed(author, [feedNotes, transcript]);
    if (author !== null && !confirmed) unauthored.push({ at, name, author });
    kept.push({
      kind,
      startSeconds: at,
      name,
      ...(confirmed && { author }),
      ...(link !== null && { url: link }),
    });
  }
  return { kept, dropped, unauthored };
}

// Whether each author in "C.S. Lewis and Martin Luther" is named by one of the
// sources.
export const isAuthorNamed = (author: string, sources: readonly string[]) =>
  authorNames(author).every((name) =>
    sources.some((source) => holds(words(source), words(name)))
  );

// Each author in "C.S. Lewis and Martin Luther". A comma before "Jr." is part
// of a name.
export const authorNames = (author: string): string[] =>
  author
    .split(/\s+and\s+|\s*[&;]\s*|,(?!\s*(?:jr|sr|i{2,3})\b)/i)
    .map((name) => name.trim())
    .filter((name) => name !== "");

// Whether `text` says `named`'s words in a row, either one's possessive
// "'s" aside: "Calvin's Institutes" names Calvin.
export function holds(
  text: readonly string[],
  named: readonly string[]
): boolean {
  const bare = (word: string | undefined) => word?.replace(/'s$/, "");
  return (
    named.length > 0 &&
    text.some((_, i) =>
      named.every((word, k) => bare(text[i + k]) === bare(word))
    )
  );
}

// Each note checked against the Transcript's cues and the ESV API, which
// confirms the reference: a note is kept only when the route that opens its
// passage takes the reference, the ESV gives exactly the verses it names, and
// it sits at the start of a cue, near where the reference is said aloud, or
// the passage's words are quoted or echoed. What the ESV API finds is compared
// here and never kept. Throws when the ESV API can't answer.
export async function checkScriptureNotes(
  answers: readonly ScriptureAnswer[],
  cues: readonly Pick<Cue, "startSeconds" | "text">[],
  lookUp: LookUpPassage
): Promise<CheckedNotes> {
  const kept: ScriptureMarginNote[] = [];
  const dropped: DroppedNote[] = [];
  for (const answer of answers) {
    const checked = await checkNote(answer, cues, lookUp);
    if ("reason" in checked) dropped.push({ ...answer, ...checked });
    else kept.push(checked);
  }
  return { kept, dropped };
}

async function checkNote(
  { at, reference: given }: ScriptureAnswer,
  cues: readonly Pick<Cue, "startSeconds" | "text">[],
  lookUp: LookUpPassage
): Promise<ScriptureMarginNote | { reason: string }> {
  const reference = parseReference(given);
  const problem = placeProblem(given, at, cues);
  if (reference === null || problem !== null) {
    return { reason: problem ?? "the passage route can't take it" };
  }
  const found = await lookUp(reference.text);
  if (found === null) return { reason: "the ESV has no such passage" };
  if (!isWhatWasAsked(reference, found)) {
    return { reason: `the ESV API gave ${found.reference} for it` };
  }
  // The ESV's own spelling, "Genesis 1:26–28", where the route takes it.
  const asEsv = parseReference(found.reference);
  const near = words(nearText(cues, at));
  if (
    !isSaidAloud(found.reference, asEsv ?? reference, near) &&
    !isQuotedOrEchoed(found, near, namesVerses(reference, found))
  ) {
    return {
      reason: "it isn't said aloud there, nor are its words quoted or echoed",
    };
  }
  return {
    kind: "scripture",
    startSeconds: at,
    reference: asEsv === null ? reference.text : found.reference,
  };
}

// Why a note can't sit in this Transcript, or null when it can: the route
// that opens its passage must take its reference, and a cue must start where
// it does. A hand edit can break either, so the Episode feed asks again.
export function placeProblem(
  reference: string,
  startSeconds: number,
  cues: readonly Pick<Cue, "startSeconds">[]
): string | null {
  if (parseReference(reference) === null) {
    return "the passage route can't take it";
  }
  return cueProblem(startSeconds, cues);
}

// Why a saved note can't sit in this Transcript, or null when it can: a
// Scripture note as `placeProblem` says, and a book or person note needs a
// cue starting where it does and, for any link, a web address. A hand edit
// can break any of these, so the Episode feed asks again.
export function noteProblem(
  note: MarginNote,
  cues: readonly Pick<Cue, "startSeconds">[]
): string | null {
  if (note.kind === "scripture") {
    return placeProblem(note.reference, note.startSeconds, cues);
  }
  const { url } = note;
  const web = url === undefined || isWebAddress(url);
  return (
    cueProblem(note.startSeconds, cues) ??
    (web ? null : `its link, ${url}, isn't a web address`)
  );
}

export const isWebAddress = (url: string) =>
  /^https?:$/.test(URL.parse(url)?.protocol ?? "");

const cueProblem = (
  at: number,
  cues: readonly Pick<Cue, "startSeconds">[]
): string | null =>
  cues.some((cue) => cue.startSeconds === at)
    ? null
    : `no cue starts at ${at} seconds`;

// Whether the reference, as written, is said aloud near the cue starting at
// `at`, without asking the ESV: `npm run try-margin-notes` asks this when it
// has no key.
export function isSaidNear(
  reference: string,
  at: number,
  cues: readonly Pick<Cue, "startSeconds" | "text">[]
): boolean {
  const parsed = parseReference(reference);
  return (
    parsed !== null && isSaidAloud(reference, parsed, words(nearText(cues, at)))
  );
}

// How far from a note's cue, either side, its reference may be said or its
// words quoted: a speaker often names the passage, then reads it.
export const NEAR_SECONDS = 45;

// How many words in a row of the passage a speaker must say for it to count
// as quoted, or the whole passage if it's shorter. Fewer, and common phrases
// ("and the Lord said") would pass.
export const QUOTED_WORDS = 6;

function nearText(
  cues: readonly Pick<Cue, "startSeconds" | "text">[],
  at: number
): string {
  return cues
    .filter(({ startSeconds }) => Math.abs(startSeconds - at) <= NEAR_SECONDS)
    .map(({ text }) => text)
    .join(" ");
}

// Lowercase words and numbers: "Ephesians 2:8," is "ephesians", "2", "8".
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .split(/[^\p{L}\p{N}']+/u)
    .map((word) => word.replace(/^'+|'+$/g, ""))
    .filter((word) => word !== "");
}

const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
];

const isNumber = (word: string | undefined, n: number) =>
  word === String(n) || word === NUMBER_WORDS[n];

// How a book's number is said: "1 John" is also "First John" or "One John".
const ORDINALS: { [n: string]: readonly string[] } = {
  "1": ["1", "1st", "first", "one"],
  "2": ["2", "2nd", "second", "two"],
  "3": ["3", "3rd", "third", "three"],
};

// The ways a book's name is said, each as its words: the ESV's own name, with
// its number said any way, and the other name of the Psalms and the Song.
function spokenBook(book: string): string[][] {
  const [first = "", ...rest] = words(book);
  const named = ORDINALS[first]
    ? ORDINALS[first].map((number) => [number, ...rest])
    : [[first, ...rest]];
  if (first === "psalm" || first === "psalms") return [["psalm"], ["psalms"]];
  if (book.startsWith("Song of")) {
    return [
      ["song", "of", "solomon"],
      ["song", "of", "songs"],
    ];
  }
  return named;
}

// Whether the reference is said in `near`: its book, then its chapter, then
// its first verse when it names one ("Genesis 1, 26 through 28"), with up to
// one word between ("Ephesians chapter 2 verse 8"). `written` is the reference
// as written, whose book this takes: the ESV's spelling when the writer checks
// a note, the note's own when `isSaidNear` does. The numbers are the parsed
// reference's.
function isSaidAloud(
  written: string,
  { from, fromVerse }: Reference,
  near: readonly string[]
): boolean {
  const book = written.replace(/\s+\d.*$/, "");
  const numbers = fromVerse === undefined ? [from] : [from, fromVerse];
  return spokenBook(book).some((name) =>
    near.some((_, i) => {
      if (!name.every((word, k) => near[i + k] === word)) return false;
      let at = i + name.length;
      for (const n of numbers) {
        const next = [0, 1].find((skip) => isNumber(near[at + skip], n));
        if (next === undefined) return false;
        at += next + 1;
      }
      return true;
    })
  );
}

// Whether `near` quotes the passage, QUOTED_WORDS of its words in a row or all
// of a shorter one, or echoes it (`isEchoed`, src/lib/allusions.ts), which
// counts only when the reference says which verses it means. Verse numbers and
// Crossway's "(ESV)" aren't words of it.
function isQuotedOrEchoed(
  { html }: FoundPassage,
  near: readonly string[],
  ofVerses: boolean
): boolean {
  const passage = words(textContent(parseDocument(html))).filter(
    (word) => !/\d/.test(word)
  );
  if (passage.at(-1) === "esv") passage.pop();
  const spoken = near.filter((word) => !/\d/.test(word));
  return isQuoted(passage, spoken) || (ofVerses && isEchoed(passage, spoken));
}

// Whether a reference names verses, not whole chapters: "Hosea 4:6", or
// "Jude 3" in a book of one chapter, where the ESV finds that verse alone.
const namesVerses = (
  { from, fromVerse, to }: Reference,
  { first, last }: FoundPassage
) =>
  fromVerse !== undefined ||
  (last.chapter === 1 && first.verse === from && last.verse === (to ?? from));

function isQuoted(
  passage: readonly string[],
  spoken: readonly string[]
): boolean {
  const needed = Math.min(QUOTED_WORDS, passage.length);
  if (needed === 0) return false;
  // The longest run of words both say in a row, by dynamic programming.
  let previous = new Array<number>(spoken.length + 1).fill(0);
  for (const word of passage) {
    const row = new Array<number>(spoken.length + 1).fill(0);
    for (const [j, said] of spoken.entries()) {
      if (said !== word) continue;
      row[j + 1] = (previous[j] ?? 0) + 1;
      if ((row[j + 1] ?? 0) >= needed) return true;
    }
    previous = row;
  }
  return false;
}
