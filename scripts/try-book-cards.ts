// What the Book cards' guard makes of samples on a live Episode, and whether
// Open Library has each kept book's cover. Asks Claude for nothing and saves
// nothing. The books are checked against the Transcript, and the Feed notes of
// the live Episode its file name is for. Logic: src/lib/try-book-cards.ts.
// Usage (docs/deploy.md, Episode writer, says where the live ones are), with a
// JSON list of books on each line of the second file:
//   npm run try-book-cards -- <transcript.vtt> <file>
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { droppedLinks } from "@/content/dropped-links";
import { feed } from "@/content/feed";
import type { SavedBook } from "@/lib/book-cards";
import { findCovers } from "@/lib/book-covers";
import { fetchWithTimeout } from "@/lib/download";
import { sourcesOf } from "@/lib/episode-writer";
import { keptLinks } from "@/lib/show-notes";
import { tryBookCards } from "@/lib/try-book-cards";
import { recapRules } from "./recap-rules";

const [transcript, samples] = process.argv.slice(2);
if (!transcript || !samples) {
  console.error(
    "Usage: npm run try-book-cards -- <transcript.vtt> <file with books on each line>"
  );
  process.exit(1);
}

// The address of the cover a build would save, or why there is none.
async function findCover(book: SavedBook): Promise<string> {
  let asked = "";
  const log: string[] = [];
  const covers = await findCovers([book], {
    files: {
      overrides: async () => [],
      readOverride: async () => new Uint8Array(),
      save: async (name) => ({ src: name, width: 0, height: 0 }),
    },
    openLibrary: (url) => {
      asked = url;
      return fetchWithTimeout(url);
    },
    warn: (message) => log.push(message),
  });
  return covers.size > 0 ? asked : log.join(" ");
}

async function main(vttFile: string, samplesFile: string): Promise<number> {
  // "<guid>.vtt" or "<guid>.cleaned.vtt", the guid encoded.
  const guid = decodeURIComponent(
    basename(vttFile).replace(/(?:\.cleaned)?\.vtt$/, "")
  );
  const episode = (await feed.freshEpisodes()).find((e) => e.guid === guid);
  if (episode === undefined) {
    console.error(`No live Episode has the guid "${guid}"`);
    return 1;
  }
  const { feedNotes, transcript: said } = sourcesOf(
    episode,
    readFileSync(vttFile, "utf8")
  );
  return tryBookCards(
    readFileSync(samplesFile, "utf8"),
    {
      feedNotes,
      links: keptLinks(episode.feedNotesHtml, droppedLinks),
      transcript: said,
      neverNamed: recapRules.neverNamed,
    },
    findCover,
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
