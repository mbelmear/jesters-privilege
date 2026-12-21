// What the Scripture Margin notes' guard makes of samples on a Transcript,
// with the words of each one's cue. Asks Claude for nothing and saves nothing;
// with ESV_API_KEY it asks the ESV API, as the Episode writer does, and prints
// none of a passage's text. Logic: src/lib/try-margin-notes.ts.
// Usage (docs/deploy.md, Episode writer, says where the live ones are), with a
// JSON list of notes on each line of the second file:
//   npm run try-margin-notes -- <transcript.vtt> <file>
import { readFileSync } from "node:fs";
import { fetchWithTimeout } from "@/lib/download";
import { tryMarginNotes } from "@/lib/try-margin-notes";
import { esvLookup } from "@/worker/adapters";

const [transcript, samples] = process.argv.slice(2);
if (!transcript || !samples) {
  console.error(
    "Usage: npm run try-margin-notes -- <transcript.vtt> <file with Margin notes on each line>"
  );
  process.exit(1);
}
const key = process.env.ESV_API_KEY;

tryMarginNotes(
  readFileSync(transcript, "utf8"),
  readFileSync(samples, "utf8"),
  key ? esvLookup(key, fetchWithTimeout) : null,
  (line) => console.log(line)
).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  }
);
