// Refills, in place, each `//` paragraph of the files named that has a line
// past 80 columns (src/lib/rewrap-comments.ts). Run by the pre-commit hook on
// staged files, through lint-staged.
// Usage: tsx scripts/rewrap-comments.ts <file>...
import { readFileSync, writeFileSync } from "node:fs";
import { rewrapComments } from "@/lib/rewrap-comments";

for (const file of process.argv.slice(2)) {
  const source = readFileSync(file, "utf8");
  const rewrapped = rewrapComments(source);
  if (rewrapped !== source) writeFileSync(file, rewrapped);
}
