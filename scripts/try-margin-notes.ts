// What the Margin notes' guards make of samples on a Transcript, with the words
// of each one's cue. Asks Claude for nothing and saves nothing; with
// ESV_API_KEY it asks the ESV API, as the Episode writer does, and prints none
// of a passage's text. A book or person note is checked against the Feed notes
// of the live Episode the Transcript's file name is for. Logic:
// src/lib/try-margin-notes.ts. Usage (docs/episode-writer.md, Fixing a piece by
// hand, says where the live ones are), with a JSON list of notes on each line
// of the second file:
//   npm run try-margin-notes -- <transcript.vtt> <file>
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { droppedLinks } from "@/content/dropped-links";
import { feed } from "@/content/feed";
import { fetchWithTimeout } from "@/lib/download";
import { feedNotesText } from "@/lib/feed";
import { keptLinks } from "@/lib/show-notes";
import { tryMarginNotes } from "@/lib/try-margin-notes";
import { esvLookup } from "@/worker/adapters";
import { recapRules } from "./recap-rules";

const [transcript, samples] = process.argv.slice(2);
if (!transcript || !samples) {
  console.error(
    "Usage: npm run try-margin-notes -- <transcript.vtt> <file with Margin notes on each line>"
  );
  process.exit(1);
}
const key = process.env.ESV_API_KEY;

async function main(vttFile: string, samplesFile: string): Promise<number> {
  // "<guid>.vtt" or "<guid>.cleaned.vtt", the guid encoded.
  const guid = decodeURIComponent(
    basename(vttFile).replace(/(?:\.cleaned)?\.vtt$/, "")
  );
  const episode = (await feed.freshEpisodes()).find((e) => e.guid === guid);
  if (episode === undefined) {
    console.log(
      `No live Episode has the guid "${guid}", so a book or person note is checked against the Transcript alone`
    );
  }
  const feedNotesHtml = episode?.feedNotesHtml ?? "";
  return tryMarginNotes(
    readFileSync(vttFile, "utf8"),
    readFileSync(samplesFile, "utf8"),
    key ? esvLookup(key, fetchWithTimeout) : null,
    {
      feedNotes: feedNotesText(feedNotesHtml),
      links: keptLinks(feedNotesHtml, droppedLinks).map(
        ({ address }) => address
      ),
      neverNamed: recapRules.neverNamed,
    },
    (line) => console.log(line)
  );
}

main(transcript, samples).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  }
);
