// The Margin notes (GLOSSARY.md): AI points at what a speaker quotes or names,
// beside the cue where it's said. They publish with no one reading them first
// (ADR 0006), so a note that can't be confirmed is left out, not shown wrong.
// So far they're Scripture's (#364; #365 adds books and people): a Bible
// reference, whose passage the page's panel fetches from the Worker's passage
// route (src/lib/passage.ts).
// A note only points: it holds the reference, never words about what anyone
// meant.
import { textContent } from "domutils";
import { parseDocument } from "htmlparser2";
import {
  isWhatWasAsked,
  parseReference,
  type FoundPassage,
  type LookUpPassage,
  type Reference,
} from "./passage";
import type { Cue } from "./transcript";

export type MarginNote = {
  kind: "scripture";
  // The start of the Transcript cue it sits beside.
  startSeconds: number;
  // In a form the passage route takes: "Ephesians 2:8–9".
  reference: string;
};

// A Scripture Margin note as the model answers it, `at` a cue's start.
export type ScriptureAnswer = { at: number; reference: string };

// A note as the page shows it, with its passage's page on esv.org, which the
// passage panel links to.
export type ShownNote = Pick<MarginNote, "startSeconds" | "reference"> & {
  url: string;
};

// What the guard made of the model's notes: those it keeps, as they're saved,
// and those it leaves out.
export type CheckedNotes = { kept: MarginNote[]; dropped: DroppedNote[] };

// A note the guard left out, and why.
export type DroppedNote = ScriptureAnswer & { reason: string };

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

// The notes as they're saved, or null when `value` isn't a list of them.
export function marginNotesSaved(value: unknown): MarginNote[] | null {
  if (!Array.isArray(value)) return null;
  const notes: MarginNote[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const held = new Map<string, unknown>(Object.entries(item));
    const startSeconds = held.get("startSeconds");
    const reference = held.get("reference");
    if (
      held.get("kind") !== "scripture" ||
      typeof startSeconds !== "number" ||
      typeof reference !== "string"
    ) {
      return null;
    }
    notes.push({
      kind: "scripture",
      startSeconds,
      reference: reference.trim(),
    });
  }
  return notes;
}

// Each note checked against the Transcript's cues and the ESV API, which
// confirms the reference: a note is kept only when the route that opens its
// passage takes the reference, the ESV gives exactly the verses it names, and
// it sits at the start of a cue, near where the reference is said aloud or
// the passage's words are quoted. What the ESV API finds is compared here
// and never kept. Throws when the ESV API can't answer.
export async function checkScriptureNotes(
  answers: readonly ScriptureAnswer[],
  cues: readonly Pick<Cue, "startSeconds" | "text">[],
  lookUp: LookUpPassage
): Promise<CheckedNotes> {
  const kept: MarginNote[] = [];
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
): Promise<MarginNote | { reason: string }> {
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
    !isQuoted(found, near)
  ) {
    return { reason: "it isn't said aloud there, nor are its words quoted" };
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
  if (!cues.some((cue) => cue.startSeconds === startSeconds)) {
    return `no cue starts at ${startSeconds} seconds`;
  }
  return null;
}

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
function words(text: string): string[] {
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

// Whether `near` says QUOTED_WORDS of the passage's words in a row, or all of
// a shorter one. Verse numbers and Crossway's "(ESV)" aren't words of it.
function isQuoted({ html }: FoundPassage, near: readonly string[]): boolean {
  const passage = words(textContent(parseDocument(html))).filter(
    (word) => !/\d/.test(word)
  );
  if (passage.at(-1) === "esv") passage.pop();
  const needed = Math.min(QUOTED_WORDS, passage.length);
  if (needed === 0) return false;
  const spoken = near.filter((word) => !/\d/.test(word));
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
