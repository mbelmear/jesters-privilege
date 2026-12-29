/**
 * @jest-environment node
 */
import { addedDrafts } from "@/lib/pr-gate/added-drafts";

// Each commit's files, made up.
const git = (commits: Record<string, Record<string, string>>) => ({
  fileAt: (commit: string, path: string) => commits[commit]?.[path],
});
const FILE = "src/content/home.ts";
const draft = (n: number) => '{ text: "A", draft: true }\n'.repeat(n);

describe("addedDrafts", () => {
  it("counts the marks a file gains over main's", () => {
    const at = git({
      "origin/main": { [FILE]: draft(1) },
      head: { [FILE]: draft(3) },
    });
    expect(addedDrafts(at, "head", [FILE])).toEqual([{ file: FILE, count: 2 }]);
  });

  it.each([
    ["as many as main's", { [FILE]: draft(2) }, { [FILE]: draft(2) }],
    ["fewer than main's", { [FILE]: draft(2) }, { [FILE]: draft(1) }],
    ["a deleted file", { [FILE]: draft(2) }, {}],
    [
      "a comment about them",
      {},
      { [FILE]: "// `draft: true` until approved\n * draft: true\n" },
    ],
  ])("finds none in %s", (_, main, head) => {
    expect(
      addedDrafts(git({ "origin/main": main, head }), "head", [FILE])
    ).toEqual([]);
  });

  it("reads only the content files", () => {
    const path = "tests/person.ts";
    expect(
      addedDrafts(git({ head: { [path]: draft(1) } }), "head", [path])
    ).toEqual([]);
  });
});
