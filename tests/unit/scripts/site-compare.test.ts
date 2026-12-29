/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoRoot, scriptsDir } from "../../paths";

describe("site:compare", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "site-compare-"));
    for (const [side, word] of [
      ["before", "humor, honor"],
      ["after", "humour, honour"],
    ]) {
      const built = join(dir, side, "_next/static", `id-${side}`);
      mkdirSync(built, { recursive: true });
      writeFileSync(join(built, "_buildManifest.js"), "");
      writeFileSync(join(dir, side, "a.html"), `<body><p>${word}</p></body>`);
    }
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const compare = (...args: string[]) =>
    spawnSync(
      join(repoRoot, "node_modules/.bin/tsx"),
      [join(scriptsDir, "site-compare.ts"), ...args],
      { cwd: repoRoot, encoding: "utf8" }
    );
  const sides = () => [join(dir, "before"), join(dir, "after")];

  it("adds the words that changed with --words, wherever it's put", () => {
    const listed = "Identical: 1\nDIFFERENT: 1\n  a.html (body)\n";
    expect(compare(...sides())).toMatchObject({ status: 1, stdout: listed });
    expect(compare("--words", ...sides())).toMatchObject({
      status: 1,
      stdout: `${listed}Words changed:\n  a.html\n    - humor, | honor\n    + humour, | honour\n`,
    });
  });

  it("says when no word changed", () => {
    const [before] = sides();
    expect(compare(before, before, "--words")).toMatchObject({
      status: 0,
      stdout: "Identical: 2\nWords changed: none\n",
    });
  });

  it("refuses an option it doesn't know", () => {
    expect(compare(...sides(), "--word")).toMatchObject({
      status: 2,
      stderr:
        "Usage: npm run site:compare -- <before out/> <after out/> [--words]\n",
    });
  });
});
