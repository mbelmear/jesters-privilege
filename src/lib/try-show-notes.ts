// What the Show notes' guard makes of samples on real Episodes, to try a
// change to it on Feed notes nobody made up for its tests, and what stands in
// for the Show notes of each. Run by scripts/try-show-notes.ts.
import { isStrings, showNotesHtml } from "./episode-writer";
import type { Episode } from "./feed";
import {
  showNotesProblem,
  type SizedEpisode,
  withoutDroppedLinks,
  type ShowNotesRules,
} from "./show-notes";

// Tries each line of `text`, a JSON list of paragraphs as the model answers
// them, on each Episode, and returns the exit code: 1 when a line can't be
// read or there is none.
export function tryShowNotes(
  text: string,
  episodes: readonly (Pick<Episode, "title" | "feedNotesHtml"> &
    SizedEpisode)[],
  rules: ShowNotesRules,
  log: (line: string) => void
): number {
  const samples: string[] = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (line.trim() === "") continue;
    const paragraphs = paragraphsIn(line);
    if (paragraphs === null) {
      log(
        `Line ${i + 1} isn't Show notes: write ["<paragraph>", "<paragraph>"]`
      );
      return 1;
    }
    samples.push(showNotesHtml(paragraphs));
  }
  if (samples.length === 0) {
    log("No Show notes to try: put some on each line");
    return 1;
  }
  for (const episode of episodes) {
    log(episode.title);
    log(
      `  without any: ${withoutDroppedLinks(episode.feedNotesHtml, rules.droppedLinks)}`
    );
    for (const html of samples) {
      const reason = showNotesProblem(html, episode, rules);
      log(
        reason === null ? `  passes: ${html}` : `  fails, as ${reason}: ${html}`
      );
    }
  }
  return 0;
}

function paragraphsIn(line: string): string[] | null {
  try {
    const value: unknown = JSON.parse(line);
    return isStrings(value) ? value : null;
  } catch {
    return null;
  }
}
