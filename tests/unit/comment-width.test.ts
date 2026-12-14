/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "../paths";

// Comments wrap at 80 columns, indent included, which Prettier leaves to the
// writer (#338's retro): #345 spent a review round on two rewraps that ran
// long. A line that can't wrap is exempt: one holding a URL, an
// eslint-disable directive, or a command (a `Usage:` line, or one indented
// under it).
const WIDTH = 80;

/** A comment line: `//`, or a line of a block comment. */
const COMMENT = /^\s*(?:\/\/|\/\*|\*)/;
const EXEMPT = /https?:\/\/|eslint-disable|Usage:|^\s*\/\/ {3}|^\s*\* {3}/;

const files = execFileSync("git", ["ls-files", "*.ts", "*.tsx", "*.mjs"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

describe("comment width", () => {
  it(`wraps every comment line at ${WIDTH} columns`, () => {
    const long = files.flatMap((path) =>
      readFileSync(join(repoRoot, path), "utf8")
        .split("\n")
        .flatMap((line, i) =>
          line.length > WIDTH && COMMENT.test(line) && !EXEMPT.test(line)
            ? [`${path}:${i + 1} is ${line.length} columns`]
            : []
        )
    );
    expect(long).toEqual([]);
  });
});
