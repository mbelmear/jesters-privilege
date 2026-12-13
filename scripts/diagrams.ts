// Fails when Mermaid rejects a diagram in the repo's Markdown, naming the file
// and line of each, so a broken diagram shows before GitHub is asked to draw
// it. tests/unit/scripts/diagrams.test.ts runs it, so `npm test` does too.
// The logic is src/lib/mermaid-blocks.ts. Mermaid's version is this repo's,
// not GitHub's, so a diagram that passes may still draw badly: look at the
// PR's rich diff too (docs/testing.md, Diagrams).
// Usage: npm run diagrams -- [file.md ...] (default: every tracked .md file)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { diagramFailures } from "@/lib/mermaid-blocks";

async function main() {
  // Mermaid cleans labels with DOMPurify, which needs a window to start.
  const { window } = new JSDOM("");
  Object.assign(globalThis, { window, document: window.document });
  const { default: mermaid } = await import("mermaid");

  const paths =
    process.argv.length > 2
      ? process.argv.slice(2)
      : execFileSync("git", ["ls-files", "*.md"], { encoding: "utf8" })
          .split("\n")
          .filter((path) => path && existsSync(path));

  const failures = await diagramFailures(
    paths.map((path) => ({ path, text: readFileSync(path, "utf8") })),
    (source) => mermaid.parse(source)
  );
  for (const failure of failures) console.error(failure);
  process.exitCode = failures.length > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
