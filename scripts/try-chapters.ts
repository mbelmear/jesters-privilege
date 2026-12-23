// What the Chapters' guard makes of samples on a Transcript, with the words
// each opens on. Asks Claude for nothing and saves nothing. Logic:
// src/lib/try-chapters.ts. Usage (docs/episode-writer.md, Fixing a piece by
// hand, says where the live ones are), with a JSON list of Chapters on each
// line of the second file:
//   npm run try-chapters -- <transcript.vtt> <file>
import { readFileSync } from "node:fs";
import { tryChapters } from "@/lib/try-chapters";
import { recapRules } from "./recap-rules";

const [transcript, samples] = process.argv.slice(2);
if (!transcript || !samples) {
  console.error(
    "Usage: npm run try-chapters -- <transcript.vtt> <file with Chapters on each line>"
  );
  process.exit(1);
}

process.exitCode = tryChapters(
  readFileSync(transcript, "utf8"),
  readFileSync(samples, "utf8"),
  recapRules.neverNamed,
  (line) => console.log(line)
);
