/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "../paths";

// The ESV API's text is never stored in the repo, nor read by an AI system
// (ADR 0006), and a fixture pasted from a real answer would do both (retro of
// #363). The one passage whose classes were recorded (2026-12-15) had its verse
// numbers in "verse-num" and its closing "(ESV)" in "copyright", quoted plainly
// or, inside JSON, with a backslash. A passage pasted without its markup looks
// like any other Scripture the site quotes, so review still checks that.
const ESV_MARKUP = /class=\\?["'][^"']*\b(?:verse-num|copyright)\b/;

// This file holds the samples.
const files = execFileSync("git", ["ls-files", "-z"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\0")
  .filter((path) => path && path !== "tests/unit/esv-text.test.ts");

describe("the ESV API's text", () => {
  // Made up around the recorded classes.
  it.each([
    '<b class="verse-num" id="v1">8 </b>',
    '{"html":"<b class=\\"verse-num inline\\">8 </b>"}',
    "<b class='chapter verse-num'>",
    '<a href="http://www.esv.org" class="copyright">ESV</a>',
  ])("is known by its markup: %s", (sample) => {
    expect(ESV_MARKUP.test(sample)).toBe(true);
  });

  it("is in no file of the repo", () => {
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.filter((path) =>
        ESV_MARKUP.test(readFileSync(join(repoRoot, path), "utf8"))
      )
    ).toEqual([]);
  });
});
