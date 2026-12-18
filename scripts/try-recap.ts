// What the Recap's guard makes of sample Recaps on every live Episode with a
// Transcript. Asks Claude for nothing and saves nothing. Logic:
// src/lib/try-recap.ts.
// Usage, with a Recap on each line of the file:
//   npm run try-recap -- <file>
import { readFileSync } from "node:fs";
import { feed } from "@/content/feed";
import { parseFeed } from "@/lib/feed";
import { tryRecaps } from "@/lib/try-recap";
import { recapRules } from "./recap-rules";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run try-recap -- <file with a Recap on each line>");
  process.exit(1);
}

async function main(file: string): Promise<number> {
  const found = await feed.lookUp();
  return tryRecaps(
    readFileSync(file, "utf8"),
    parseFeed(found.feed),
    recapRules,
    {
      transcript: async ({ guid }) => found.transcripts.get(guid)?.vtt ?? null,
      log: (line) => console.log(line),
    }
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
