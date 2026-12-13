/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoRoot, scriptsDir } from "../../paths";

// GitHub draws a Markdown file's Mermaid diagrams only once it is pushed, so
// this runs real Mermaid on each one first (src/lib/mermaid-blocks.ts).
function diagrams(...paths: string[]) {
  return spawnSync(
    join(repoRoot, "node_modules/.bin/tsx"),
    [join(scriptsDir, "diagrams.ts"), ...paths],
    { cwd: repoRoot, encoding: "utf8" }
  );
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "diagrams-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it("passes every diagram in the repo's Markdown", () => {
  const run = diagrams();
  expect(run.stderr).toBe("");
  expect(run.status).toBe(0);
});

it("fails naming a diagram Mermaid rejects, and passes one it draws", () => {
  const good = join(dir, "good.md");
  const bad = join(dir, "bad.md");
  writeFileSync(good, "```mermaid\nstateDiagram-v2\n  [*] --> empty\n```\n");
  writeFileSync(
    bad,
    "# Guide\n\n```mermaid\nstateDiagram-v2\n  empty --> : play {\n```\n"
  );

  const run = diagrams(good, bad);

  expect(run.status).toBe(1);
  expect(run.stderr).toContain(`${bad}:3: Parse error on line 2`);
  expect(run.stderr).not.toContain(good);
});
