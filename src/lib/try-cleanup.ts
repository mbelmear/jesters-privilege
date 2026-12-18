// What the cleaned Transcript's guard makes of a cleanup of a real Transcript,
// to try a change to it on words nobody made up for its tests, or to check a
// hand edit. Run by scripts/try-cleanup.ts.
import { parseCues } from "./transcript";
import { changedWords, cleanupProblem } from "./transcript-cleanup";

// Holds `cleaned` to `raw`, each a WebVTT file's text, logs each cue whose
// words changed and the verdict, and returns the exit code: 1 when it fails.
export function tryCleanup(
  raw: string,
  cleaned: string,
  log: (line: string) => void
): number {
  const cues = parseCues(raw);
  const answer = parseCues(cleaned).map(({ startSeconds, text }) => ({
    at: startSeconds,
    text,
  }));
  if (answer.length === cues.length) {
    for (const [i, cue] of cues.entries()) {
      const after = answer.slice(i, i + 1);
      if (changedWords([cue], after).changed === 0) continue;
      log(`${cue.startSeconds} seconds: ${cue.text}`);
      log(`        -> ${after.map(({ text }) => text).join("")}`);
    }
  }
  const problem = cleanupProblem(cues, answer);
  if (problem !== null) {
    log(`fails, as ${problem}`);
    return 1;
  }
  const { changed, total } = changedWords(cues, answer);
  log(`passes: it changes ${changed} of ${total} words`);
  return 0;
}
