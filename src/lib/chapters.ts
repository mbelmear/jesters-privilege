// The Chapters (GLOSSARY.md): AI divides an Episode into titled stretches, each
// opened from where it starts. They publish with no one reading them first
// (ADR 0006), so one that would open the wrong moment leaves the Episode with
// none.
import { oneLine } from "./one-line";
import type { Cue } from "./transcript";

export type Chapter = { startSeconds: number; title: string };

// How many an Episode has, when it has any (#362).
export const CHAPTER_COUNT = { min: 4, max: 8 } as const;

// Why these can't be shown beside the Transcript these cues are from, or null
// when they can. `neverNamed` are the names no title may hold.
export function chaptersProblem(
  chapters: readonly Chapter[],
  cues: readonly Pick<Cue, "startSeconds">[],
  neverNamed: readonly string[]
): string | null {
  const { min, max } = CHAPTER_COUNT;
  if (chapters.length < min || chapters.length > max) {
    return `there are ${chapters.length}, not ${min} to ${max}`;
  }
  const starts = new Set(cues.map(({ startSeconds }) => startSeconds));
  for (const [i, { startSeconds, title }] of chapters.entries()) {
    if (!/[\p{L}\p{N}]/u.test(title)) {
      return `the one at ${startSeconds} seconds has no words in its title`;
    }
    if (!starts.has(startSeconds)) {
      return `no cue starts at ${startSeconds} seconds, where "${title}" does`;
    }
    const before = chapters[i - 1];
    if (before && before.startSeconds >= startSeconds) {
      return `"${title}" starts no later than "${before.title}" before it`;
    }
  }
  const banned = neverNamed.find((name) =>
    chapters.some(({ title }) =>
      title.toLowerCase().includes(name.toLowerCase())
    )
  );
  return banned === undefined ? null : `they name "${banned}"`;
}

// Chapters as the model answers them, each starting `at` a cue's start, or null
// when `value` isn't a list of them.
export function chaptersAnswered(value: unknown): Chapter[] | null {
  return chaptersFrom(value, "at");
}

// Chapters as they're saved, or null when `value` isn't a list of them.
export function chaptersSaved(value: unknown): Chapter[] | null {
  return chaptersFrom(value, "startSeconds");
}

function chaptersFrom(
  value: unknown,
  start: "at" | "startSeconds"
): Chapter[] | null {
  if (!Array.isArray(value)) return null;
  const chapters: Chapter[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const held = new Map<string, unknown>(Object.entries(item));
    const startSeconds = held.get(start);
    const title = held.get("title");
    if (typeof startSeconds !== "number" || typeof title !== "string") {
      return null;
    }
    chapters.push({ startSeconds, title: oneLine(title) });
  }
  return chapters;
}
