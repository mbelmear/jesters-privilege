// What the Recap's guard makes of sample Recaps on every live Episode with a
// Transcript. Asks Claude for nothing and saves nothing. Logic:
// src/lib/try-recap.ts.
// Usage, with a Recap on each line of the file:
//   npm run try-recap -- <file>
import { readFileSync } from "node:fs";
import { feed } from "@/content/feed";
import { tryRecaps } from "@/lib/try-recap";
import { recapRules } from "./recap-rules";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run try-recap -- <file with a Recap on each line>");
  process.exit(1);
}

async function main(file: string): Promise<number> {
  const { transcripts } = await feed.lookUp();
  return tryRecaps(
    readFileSync(file, "utf8"),
    await feed.freshEpisodes(),
    recapRules,
    {
      transcript: async ({ guid }) => transcripts.get(guid) ?? null,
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
