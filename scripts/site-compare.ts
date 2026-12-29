// Compares two builds of the site, to show that a refactor leaves it as main
// builds it (docs/testing.md, Comparing two builds). Usage:
//   npm run site:compare -- <before out/> <after out/> [--words]
// Exits 0 only if both hold the same things, however Next and React arranged
// them (src/lib/site-diff.ts); 1 if anything else differs; 2 if it can't
// compare them. The build ID, version and commit don't count. --words adds
// the words each page lost and gained, pages that changed alike together: for
// a change to copy, which can touch every page's files.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { changedWords, compareSites, type Site } from "../src/lib/site-diff";

const args = process.argv.slice(2);
const words = args.includes("--words");
const [beforeDir, afterDir, ...rest] = args.filter((arg) => arg !== "--words");
if (!beforeDir || !afterDir || rest.length > 0) {
  console.error(
    "Usage: npm run site:compare -- <before out/> <after out/> [--words]"
  );
  process.exit(2);
}

// latin1 keeps every byte, so an image compares as exactly as a page does.
const read = (dir: string): Site =>
  new Map(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [relative(dir, path), readFileSync(path, "latin1")])
  );

function list(heading: string, paths: string[]) {
  if (paths.length === 0) return;
  console.log(`${heading}: ${paths.length}`);
  for (const path of paths) console.log(`  ${path}`);
}

try {
  const before = read(beforeDir);
  const after = read(afterDir);
  const diff = compareSites(before, after);
  console.log(`Identical: ${diff.identical}`);
  list("Same, arranged differently", diff.rearranged);
  list("DIFFERENT", diff.different);
  if (words) {
    const changes = changedWords(before, after);
    console.log(`Words changed:${changes.length === 0 ? " none" : ""}`);
    for (const { pages, gone, came } of changes) {
      console.log(`  ${pages.join("\n  ")}`);
      if (gone.length > 0) console.log(`    - ${gone.join(" | ")}`);
      if (came.length > 0) console.log(`    + ${came.join(" | ")}`);
    }
  }
  if (diff.different.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 2;
}
