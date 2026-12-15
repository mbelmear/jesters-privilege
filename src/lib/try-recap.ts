// What the Recap's guard makes of sample Recaps on real Episodes, to try a
// change to it on words nobody made up for its tests: #359's guard passed
// every test it had, and review still found invented names that got through.
// Run by scripts/try-recap.ts.
import { feedNotesText, type Episode } from "./feed";
import { recapProblem, type RecapRules } from "./recap-guard";
import { parseTranscript } from "./transcript";

type TriedEpisode = Pick<
  Episode,
  "guid" | "title" | "feedNotesHtml" | "transcriptUrl"
>;

export type TryRecapIO = {
  // The Episode's Transcript as WebVTT, or null when it has none.
  transcript: (episode: TriedEpisode) => Promise<string | null>;
  log: (line: string) => void;
};

// Tries each line of `text` as a Recap of each Episode, and returns the exit
// code: 1 when there was nothing to try. It names no one as the model would,
// so only what the guard itself sees in the text counts.
export async function tryRecaps(
  text: string,
  episodes: readonly TriedEpisode[],
  rules: Omit<RecapRules, "episode">,
  io: TryRecapIO
): Promise<number> {
  const recaps = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (recaps.length === 0) {
    io.log("No Recaps to try: put one on each line");
    return 1;
  }
  let tried = false;
  for (const episode of episodes) {
    io.log(episode.title);
    const vtt = await io.transcript(episode);
    if (vtt === null) {
      io.log("  skipped: it has no Transcript");
      continue;
    }
    tried = true;
    const words = [
      feedNotesText(episode.feedNotesHtml),
      ...parseTranscript(vtt).map((paragraph) => paragraph.text),
    ].join(" ");
    for (const recap of recaps) {
      const reason = recapProblem(
        { recap, jesters: [], others: [] },
        { ...rules, episode: words }
      );
      io.log(
        reason === null
          ? `  passes: ${recap}`
          : `  fails, as ${reason}: ${recap}`
      );
    }
  }
  if (!tried) io.log("No Episode has a Transcript to try them on");
  return tried ? 0 : 1;
}
