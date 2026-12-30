/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "../paths";
import { phraseHits } from "../phrase-hits";

// Phrases GLOSSARY.md lists under _Avoid_ that have no other use here, each
// with the term to write instead (#281 wrote the Jesters as hosts and
// Submissions as listener messages). Words with a second meaning stay out,
// for review to catch: "host" (Spreaker, hosting, the Jesters' "Co-host"
// labels), "message", "story". "hosts" counts, but not a bio's "co-hosts".
const AVOIDED: [RegExp, string][] = [
  [/(?<!co-)\bhosts\b/i, "Jesters"],
  [/\blistener messages?\b/i, "Submission"],
  [/\blistener questions?\b/i, "Question"],
  [/\bmailbag\b/i, "Speak Freely"],
  [/\bcontact form\b/i, "Speak Freely"],
  [/\bfool confessions?\b/i, "Confession"],
  [/\bsubscribe buttons?\b/i, "Listen link"],
  [/\bplatform links?\b/i, "Listen link"],
  [/\btimestamp links?\b/i, "Moment link"],
  [/\bdeep links?\b/i, "Moment link"],
  [/\bjester history\b/i, "Fools' Gallery"],
  [/\bhistory page\b/i, "Fools' Gallery"],
  [/\bpeople cards?\b/i, "Person card"],
  [/\bclosing verses?\b/i, "King's Word"],
  [/\b(?:feed's show|spreaker(?:'s)?(?: show)?) notes\b/i, "Feed notes"],
];

// GLOSSARY.md names them to avoid them, and the other two list the
// Bible's words ("the Lord of hosts").
const LEFT_AS_WRITTEN = [
  "GLOSSARY.md",
  "package-lock.json",
  "src/lib/allusions.ts",
  "src/lib/scripture-words.ts",
  "tests/unit/glossary-terms.test.ts",
];

const files = execFileSync("git", ["ls-files"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\n")
  // Everything a person or an agent reads: docs, content, code, scripts and
  // their messages, workflows, config and styles. The lockfile only names
  // packages.
  .filter((path) => /\.(md|ts|tsx|yml|yaml|sh|json|css|vtt|xml)$/.test(path))
  .filter((path) => !LEFT_AS_WRITTEN.includes(path))
  .filter((path) => existsSync(join(repoRoot, path)));

describe("GLOSSARY.md's avoided phrases", () => {
  it("reads the docs, the content and the code", () => {
    expect(files).toEqual(
      expect.arrayContaining([
        "README.md",
        "docs/architecture.md",
        "src/content/jesters.ts",
      ])
    );
  });

  it("appear nowhere but GLOSSARY.md and what's left as written", () => {
    const found = files.flatMap((path) => {
      const source = readFileSync(join(repoRoot, path), "utf8");
      return AVOIDED.flatMap(([phrase, instead]) =>
        phraseHits(source, phrase).map(
          ({ line, text }) => `${path}:${line}: "${text}", write ${instead}`
        )
      );
    });

    expect(found).toEqual([]);
  });
});
