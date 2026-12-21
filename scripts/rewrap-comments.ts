// Refills, in place, each `//` paragraph of the files named that has a line
// past 80 columns (src/lib/rewrap-comments.ts). Run by the pre-commit hook on
// staged files, through lint-staged.
// Usage: tsx scripts/rewrap-comments.ts <file>...
import { readFileSync, writeFileSync } from "node:fs";
import { rewrapComments, type SourceKind } from "@/lib/rewrap-comments";

const KINDS: Record<string, SourceKind> = { ts: "ts", tsx: "tsx", mjs: "js" };

for (const file of process.argv.slice(2)) {
  const source = readFileSync(file, "utf8");
  const kind = KINDS[file.split(".").pop() ?? ""];
  if (kind === undefined)
    throw new Error(`Not a .ts, .tsx or .mjs file: ${file}`);
  const rewrapped = rewrapComments(source, kind);
  if (rewrapped !== source) writeFileSync(file, rewrapped);
}
