/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { repoRoot, scriptsDir } from "../../paths";

describe("screenshots:compare", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "screenshots-compare-"));
    for (const side of ["before", "after"]) {
      mkdirSync(join(dir, side, "ep4"), { recursive: true });
      writeFileSync(
        join(dir, side, "ep4", "phone-light.png"),
        PNG.sync.write(new PNG({ width: 2, height: 2 }))
      );
    }
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const compare = (before: string, after: string) =>
    spawnSync(
      join(repoRoot, "node_modules/.bin/tsx"),
      [
        join(scriptsDir, "screenshots-compare.ts"),
        join(dir, before),
        join(dir, after),
      ],
      { cwd: repoRoot, encoding: "utf8" }
    );

  it("says what became of each screenshot", () => {
    expect(compare("before/ep4", "after/ep4")).toMatchObject({
      status: 0,
      stdout: "same     phone-light.png\n",
    });
  });

  // #377's first compare named the folders above the shots, and its silence
  // read as no change.
  it.each([
    ["before", "after/ep4", "before"],
    ["before/ep4", "after", "after"],
  ])("fails for %s against %s, which holds none", (before, after, empty) => {
    const result = compare(before, after);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe(
      `No screenshots in ${join(dir, empty)}: name the folder that holds the PNGs\n`
    );
  });
});
