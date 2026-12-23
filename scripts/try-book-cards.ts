// What the Book cards' guard makes of samples on a live Episode, and which
// cover each kept book would get. Asks Claude for nothing and saves nothing.
// The books are checked against the Transcript, and the Feed notes of the live
// Episode its file name is for. Logic: src/lib/try-book-cards.ts. Usage
// (docs/episode-writer.md, Fixing a piece by hand, says where the live ones
// are), with a JSON list of books on each line of the second file:
//   npm run try-book-cards -- <transcript.vtt> <file>
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { droppedLinks } from "@/content/dropped-links";
import { feed } from "@/content/feed";
import type { SavedBook } from "@/lib/book-cards";
import {
  COVER_OVERRIDES,
  findCovers,
  type CoverFiles,
} from "@/lib/book-covers";
import { fetchWithTimeout } from "@/lib/download";
import { sourcesOf } from "@/lib/episode-writer";
import { keptLinks } from "@/lib/show-notes";
import { tryBookCards } from "@/lib/try-book-cards";
import { coverFiles } from "./cover-files";
import { recapRules } from "./recap-rules";

const [transcript, samples] = process.argv.slice(2);
if (!transcript || !samples) {
  console.error(
    "Usage: npm run try-book-cards -- <transcript.vtt> <file with books on each line>"
  );
  process.exit(1);
}

// Where the cover a build would save comes from, or why there is none.
async function findCover(book: SavedBook, files: CoverFiles): Promise<string> {
  let asked = "";
  const log: string[] = [];
  const covers = await findCovers([book], {
    files,
    openLibrary: (url) => {
      asked = url;
      return fetchWithTimeout(url);
    },
    warn: (message) => log.push(message),
  });
  const cover = covers.get(book.url);
  if (cover === undefined) return log[0] ?? "none";
  return cover.fromOpenLibrary ? asked : `ours, in ${COVER_OVERRIDES}/`;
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
  // Covers are made as a build makes them, but kept out of public/.
  const publicDir = mkdtempSync(join(tmpdir(), "try-book-cards-"));
  try {
    const files = await coverFiles({ publicDir });
    return await tryBookCards(
      readFileSync(samplesFile, "utf8"),
      {
        feedNotes,
        links: keptLinks(episode.feedNotesHtml, droppedLinks),
        transcript: said,
        neverNamed: recapRules.neverNamed,
      },
      (book) => findCover(book, files),
      (line) => console.log(line)
    );
  } finally {
    rmSync(publicDir, { recursive: true, force: true });
  }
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
