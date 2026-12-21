/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isExempt, WIDTH } from "@/lib/rewrap-comments";
import { repoRoot } from "../paths";

// Comments wrap at 80 columns, indent included, which Prettier leaves to the
// writer (#338's retro): #345 spent a review round on two rewraps that ran
// long. The pre-commit hook refills a long `//` paragraph itself
// (src/lib/rewrap-comments.ts, which also says which lines are exempt); this
// holds the rest, block and JSX comments too. A command or a code span too
// long to share a line goes on one of its own.

/** Each comment line of `source` past WIDTH, as "<line>: <columns>". */
function longComments(source: string): string[] {
  const long: string[] = [];
  let inBlock = false;
  source.split("\n").forEach((line, i) => {
    const opens = /^\s*(?:\/\*|\{\/\*)/.test(line);
    const comment = inBlock || opens || /^\s*\/\//.test(line);
    if (opens || inBlock) inBlock = !line.includes("*/");
    if (!comment) return;
    if (line.length > WIDTH && !isExempt(line))
      long.push(`${i + 1}: ${line.length}`);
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
