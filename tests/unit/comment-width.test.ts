/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "../paths";

// Comments wrap at 80 columns, indent included, which Prettier leaves to the
// writer (#338's retro): #345 spent a review round on two rewraps that ran
// long. A line that can't wrap is exempt: one holding a URL or an
// eslint-disable directive, a `Usage:` line, and a command indented three
// spaces past the comment marker, as under a `Usage:`. A command or a code
// span too long to share a line goes on one of its own.
const WIDTH = 80;

const UNWRAPPABLE = /https?:\/\/|eslint-disable/;
const USAGE = /^\s*(?:\/\/|\*) Usage:/;
const COMMAND = /^\s*(?:\/\/|\*) {3}(?:npm|npx|tsx|node|gh|git|scripts\/)\b/;

/** Each comment line of `source` past WIDTH, as "<line>: <columns>". */
function longComments(source: string): string[] {
  const long: string[] = [];
  let inBlock = false;
  source.split("\n").forEach((line, i) => {
    const opens = /^\s*(?:\/\*|\{\/\*)/.test(line);
    const comment = inBlock || opens || /^\s*\/\//.test(line);
    if (opens || inBlock) inBlock = !line.includes("*/");
    if (!comment) return;
    const exempt =
      UNWRAPPABLE.test(line) || USAGE.test(line) || COMMAND.test(line);
    if (line.length > WIDTH && !exempt) long.push(`${i + 1}: ${line.length}`);
  });
  return long;
}

const files = execFileSync("git", ["ls-files", "*.ts", "*.tsx", "*.mjs"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

const over = (prefix: string) => prefix + "x".repeat(WIDTH + 1 - prefix.length);

describe("comment width", () => {
  it(`wraps every comment line at ${WIDTH} columns`, () => {
    const long = files.flatMap((path) =>
      longComments(readFileSync(join(repoRoot, path), "utf8")).map(
        (found) => `${path}:${found} columns`
      )
    );
    expect(long).toEqual([]);
  });

  it("reads every line of a block or JSX comment", () => {
    expect(longComments(["/*", over(" * "), " */"].join("\n"))).toEqual([
      "2: 81",
    ]);
    expect(
      longComments(["{/* Opens here", over("   "), "*/}"].join("\n"))
    ).toEqual(["2: 81"]);
  });

  it("leaves code alone", () => {
    expect(longComments(over("const x = "))).toEqual([]);
  });

  it("exempts a Usage: line and an indented command", () => {
    expect(
      longComments(
        [over("// Usage: "), over("//   npm run "), over("//   npm run ")].join(
          "\n"
        )
      )
    ).toEqual([]);
  });

  it("holds an indented line anywhere else", () => {
    expect(longComments(["// A list:", over("//   - ")].join("\n"))).toEqual([
      "2: 81",
    ]);
  });
});
