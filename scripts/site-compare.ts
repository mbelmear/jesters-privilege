// Compares two builds of the site, to show that a refactor leaves it as main
// builds it (docs/testing.md, Comparing two builds). Usage:
//   npm run site:compare -- <before out/> <after out/>
// Exits 1 if a visitor could see a difference. Next's own code and page data
// are listed but don't fail it, since their names and contents hold hashes.
import { globSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { compareSites, type Site } from "../src/lib/site-diff";

const [beforeDir, afterDir] = process.argv.slice(2);
if (!beforeDir || !afterDir) {
  console.error("Usage: npm run site:compare -- <before out/> <after out/>");
  process.exit(2);
}

// latin1 keeps every byte, so an image compares as exactly as a page does.
const read = (dir: string): Site =>
  new Map(
    globSync("**/*", { cwd: dir })
      .filter((path) => statSync(join(dir, path)).isFile())
      .map((path) => [path, readFileSync(join(dir, path), "latin1")])
  );

function list(heading: string, paths: string[]) {
  if (paths.length === 0) return;
  console.log(`${heading}: ${paths.length}`);
  for (const path of paths) console.log(`  ${path}`);
}

try {
  const diff = compareSites(read(beforeDir), read(afterDir));
  console.log(`Identical, build ID aside: ${diff.identical}`);
  list("Same to a visitor (scripts or head order differ)", diff.sameToVisitors);
  list("Next's code and page data that changed", diff.nextFiles);
  list("DIFFERENT", diff.different);
  if (diff.different.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
