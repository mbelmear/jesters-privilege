/**
 * @jest-environment node
 */
import { execFileSync, spawnSync } from "node:child_process";
import { repoRoot } from "../paths";

// Every file under docs/ is named, by its path, in another tracked file, so a
// doc nothing points at shows up as a failure rather than as bloat: #10's
// Jester source material sat unread until #353 deleted it. Agents find ADRs
// by looking in their folder (docs/agents/domain.md), so ADRs are exempt.
// It reads what is staged, as a commit hook commits it, and keeps the GIT_* a
// hook sets: they point at this repo. This file's own mentions don't count.
const self = "tests/unit/docs-reachable.test.ts";
const docs = execFileSync("git", ["ls-files", "docs"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\n")
  .filter((path) => path !== "" && !path.startsWith("docs/adr/"));

// The whole path: one longer at either end (an .mdx for an .md, or a folder
// above docs) doesn't name it, but a bracket around it, or a full stop after
// it, does.
const named = (path: string) =>
  `(^|[^A-Za-z0-9_/.-])${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9_/.-]|\\.($|[^A-Za-z0-9_]))`;

const namedElsewhere = (path: string) =>
  spawnSync(
    "git",
    [
      "grep",
      "--cached",
      "-I",
      "--quiet",
      "-E",
      named(path),
      "--",
      ".",
      `:!${path}`,
      `:!${self}`,
    ],
    { cwd: repoRoot }
  ).status === 0;

describe("files under docs/", () => {
  it("reads the docs", () => {
    expect(docs).toEqual(
      expect.arrayContaining(["docs/spec.md", "docs/testing.md"])
    );
  });

  it("finds a doc only by its whole path", () => {
    expect(namedElsewhere("docs/spec.md")).toBe(true);
    expect(namedElsewhere("docs/spec.m")).toBe(false);
    expect(namedElsewhere("ocs/spec.md")).toBe(false);
    expect(namedElsewhere("docs/never-written.md")).toBe(false);
  });

  it("are each named by another file", () => {
    expect(docs.filter((path) => !namedElsewhere(path))).toEqual([]);
  });
});
