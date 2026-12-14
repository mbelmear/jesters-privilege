/**
 * @jest-environment node
 */
import { execFileSync, spawnSync } from "node:child_process";
import { repoRoot } from "../paths";

// Every file under docs/ is named, by its path, in another tracked file, so a
// doc nothing points at shows up as a failure rather than as bloat: #10's
// Jester source material sat unread until #353 deleted it. Agents
// read docs/adr/ as a folder (docs/agents/domain.md), so ADRs are exempt.
// Unlike the tests that run git in a throwaway repo, this one keeps the GIT_*
// a commit hook sets: they point at this repo.
const docs = execFileSync("git", ["ls-files", "docs"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\n")
  .filter((path) => path !== "" && !path.startsWith("docs/adr/"));

const namedElsewhere = (path: string) =>
  spawnSync(
    "git",
    ["grep", "--quiet", "--fixed-strings", path, "--", ".", `:!${path}`],
    { cwd: repoRoot }
  ).status === 0;

describe("files under docs/", () => {
  it("reads the docs", () => {
    expect(docs).toEqual(
      expect.arrayContaining(["docs/spec.md", "docs/testing.md"])
    );
  });

  it("are each named by another file", () => {
    expect(docs.filter((path) => !namedElsewhere(path))).toEqual([]);
  });
});
