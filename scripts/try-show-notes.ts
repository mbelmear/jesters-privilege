// What the Show notes' guard makes of samples on every live Episode, and the
// Feed notes each shows without any. Asks Claude for nothing and saves
// nothing. Logic: src/lib/try-show-notes.ts.
// Usage, with a JSON list of paragraphs on each line of the file:
//   npm run try-show-notes -- <file>
import { readFileSync } from "node:fs";
import { droppedLinks } from "@/content/dropped-links";
import { feed } from "@/content/feed";
import { tryShowNotes } from "@/lib/try-show-notes";
import { recapRules } from "./recap-rules";

const path = process.argv[2];
if (!path) {
  console.error(
    "Usage: npm run try-show-notes -- <file with Show notes on each line>"
  );
  process.exit(1);
}

async function main(file: string): Promise<number> {
  return tryShowNotes(
    readFileSync(file, "utf8"),
    await feed.freshEpisodes(),
    { droppedLinks, neverNamed: recapRules.neverNamed },
    (line) => console.log(line)
  );
}

main(path).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  }
);
