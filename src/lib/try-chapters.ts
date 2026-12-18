// What the Chapters' guard makes of samples on a real Transcript, to try a
// change to it on cues nobody made up for its tests, or to check a hand edit.
// Run by scripts/try-chapters.ts.
import {
  chaptersAnswered,
  chaptersProblem,
  chaptersSaved,
  type Chapter,
} from "./chapters";
import { formatDuration } from "./format-duration";
import { parseCues } from "./transcript";

// Tries each line of `text`, a JSON list of Chapters as the model answers them
// or as they're saved, on the Transcript, and returns the exit code: 1 when a
// line can't be read or there is none.
export function tryChapters(
  vtt: string,
  text: string,
  neverNamed: readonly string[],
  log: (line: string) => void
): number {
  const cues = parseCues(vtt);
  const samples: Chapter[][] = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (line.trim() === "") continue;
    const chapters = chaptersIn(line);
    if (chapters === null) {
      log(
        `Line ${i + 1} isn't Chapters: write [{"at": 83.46, "title": "..."}, ...]`
      );
      return 1;
    }
    samples.push(chapters);
  }
  if (samples.length === 0) {
    log("No Chapters to try: put a list of them on each line");
    return 1;
  }
  for (const chapters of samples) {
    const reason = chaptersProblem(chapters, cues, neverNamed);
    log(reason === null ? "passes:" : `fails, as ${reason}:`);
    for (const { startSeconds, title } of chapters) {
      const cue = cues.find((c) => c.startSeconds === startSeconds);
      log(
        `  ${formatDuration(startSeconds)} ${title} | ${cue?.text ?? "(no cue)"}`
      );
    }
  }
  return 0;
}

function chaptersIn(line: string): Chapter[] | null {
  try {
    const value: unknown = JSON.parse(line);
    return chaptersAnswered(value) ?? chaptersSaved(value);
  } catch {
    return null;
  }
}
