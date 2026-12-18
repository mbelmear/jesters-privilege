// What a cleaned Transcript must pass before it's saved, since it publishes
// with no one reading it first (ADR 0006): the raw one's cues at the raw one's
// times, and nearly all of its words. A cleanup only fixes misheard words and
// punctuation, so one that changes more has rewritten what was said.
import type { Cue } from "./transcript";

// How many of every 100 words a cleanup may change, over the whole Transcript.
export const MAX_CHANGED_PERCENT = 10;

// A cleaned cue as the model answers it: the raw cue's start, in seconds,
// which shows that its text belongs there, and the cleaned words.
export type CleanedCue = { at: number; text: string };

// Why the cleanup can't be published, or null when it can.
export function cleanupProblem(
  raw: readonly Cue[],
  cleaned: readonly CleanedCue[]
): string | null {
  if (cleaned.length !== raw.length) {
    return `it has ${cleaned.length} cues, not ${raw.length}`;
  }
  for (const [i, cue] of cleaned.entries()) {
    const { startSeconds, text } = raw[i] ?? {};
    if (cue.at !== startSeconds) {
      return `its cue ${i + 1} starts at ${cue.at} seconds, not ${startSeconds}`;
    }
    // A cue such as "♪" had none to keep, but an empty one would be dropped.
    const hadWords = wordsOf(text ?? "").length > 0;
    if (
      cue.text.trim() === "" ||
      (hadWords && wordsOf(cue.text).length === 0)
    ) {
      return `its cue at ${cue.at} seconds has no words`;
    }
  }
  const { changed, total } = changedWords(raw, cleaned);
  return changed * 100 > total * MAX_CHANGED_PERCENT
    ? `it changes ${changed} of ${total} words, more than ${MAX_CHANGED_PERCENT}%`
    : null;
}

// How many words the cleanup changed, added or dropped, and how many the raw
// Transcript has. Counted cue by cue, so a word moved to another cue, away
// from when it was said, counts too.
export function changedWords(
  raw: readonly Cue[],
  cleaned: readonly CleanedCue[]
): { changed: number; total: number } {
  let changed = 0;
  let total = 0;
  for (const [i, cue] of raw.entries()) {
    const said = wordsOf(cue.text);
    const kept = wordsOf(cleaned[i]?.text ?? "");
    total += said.length;
    changed += Math.max(said.length, kept.length) - inCommon(said, kept);
  }
  return { changed, total };
}

// A text's words without case or punctuation: "It's" and "its" are one word.
function wordsOf(text: string): string[] {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word !== "");
}

// How many words both hold in the same order (their longest common
// subsequence), keeping one row of its table at a time.
function inCommon(a: readonly string[], b: readonly string[]): number {
  let row: number[] = Array.from({ length: b.length + 1 }, () => 0);
  for (const word of a) {
    const next = [0];
    for (const [j, other] of b.entries()) {
      next.push(
        word === other
          ? (row[j] ?? 0) + 1
          : Math.max(row[j + 1] ?? 0, next[j] ?? 0)
      );
    }
    row = next;
  }
  return row[b.length] ?? 0;
}
