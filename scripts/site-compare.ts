// Compares two builds of the site, to show that a refactor leaves it as main
// builds it (docs/testing.md, Comparing two builds). Usage:
//   npm run site:compare -- <before out/> <after out/>
// Exits 0 only if both hold the same things, however Next and React arranged
// them (src/lib/site-diff.ts); 1 if anything else differs; 2 if it can't
// compare them. The build ID, version and commit don't count.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { compareSites, type Site } from "../src/lib/site-diff";

const [beforeDir, afterDir] = process.argv.slice(2);
if (!beforeDir || !afterDir) {
  console.error("Usage: npm run site:compare -- <before out/> <after out/>");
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
  const diff = compareSites(read(beforeDir), read(afterDir));
  console.log(`Identical: ${diff.identical}`);
  list("Same, arranged differently", diff.rearranged);
  list("DIFFERENT", diff.different);
  if (diff.different.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 2;
}
