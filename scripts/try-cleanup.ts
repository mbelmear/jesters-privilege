// What the cleaned Transcript's guard makes of a cleanup, given the raw and the
// cleaned Transcript as files. Asks Claude for nothing and saves nothing.
// Logic: src/lib/try-cleanup.ts. Usage (docs/episode-writer.md, Fixing a piece
// by hand, says where the live ones are):
//   npm run try-cleanup -- <raw.vtt> <cleaned.vtt>
import { readFileSync } from "node:fs";
import { tryCleanup } from "@/lib/try-cleanup";

const [raw, cleaned] = process.argv.slice(2);
if (!raw || !cleaned) {
  console.error("Usage: npm run try-cleanup -- <raw.vtt> <cleaned.vtt>");
  process.exit(1);
}

process.exitCode = tryCleanup(
  readFileSync(raw, "utf8"),
  readFileSync(cleaned, "utf8"),
  (line) => console.log(line)
);
