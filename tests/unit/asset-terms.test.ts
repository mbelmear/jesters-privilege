/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "../paths";

// The code is MIT, and nothing in public/ is code: the README's License section
// says whose terms each folder's files are under. #432 added other people's
// photos, and only review noticed that nothing said so.
const folders = [
  ...new Set(
    execFileSync("git", ["ls-files", "public/*/*"], {
      cwd: repoRoot,
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean)
      .map((path) => `${path.split("/").slice(0, 2).join("/")}/`)
  ),
];
const readme = readFileSync(join(repoRoot, "README.md"), "utf8");
const license = readme.slice(readme.indexOf("\n## License\n"));

describe("the README's License section", () => {
  it("is found, with folders to look for", () => {
    expect(license).toContain("MIT License");
    expect(folders).toContain("public/people/");
  });

  it.each(folders)("says whose terms %s is under", (folder) => {
    expect(license).toContain(`\`${folder}\``);
  });
});
