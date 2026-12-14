// Run by the pre-commit hook: refuses a staged version that isn't x.y.z, or is
// more than one step, or a step down, from both where the branch began (its
// merge-base with origin/main) and origin/main, and a package.json it can't
// read at either or in the index (stagedVersionProblem in
// src/lib/pr-gate/version-step.ts). The PR gate holds the full rule
// (docs/deploy.md, Versions); this catches a second `npm version` at the
// commit. Before the first commit, or without origin/main, there is nothing to
// count from, so it passes, and the PR gate still checks the PR. The import is
// relative because the tests run this from a throwaway repo, where tsx finds
// no "@/" alias.
import { spawnSync } from "node:child_process";
import { errorMessage } from "../src/lib/download";
import {
  stagedVersionProblem,
  versionOf,
} from "../src/lib/pr-gate/version-step";

const git = (...args: string[]) => {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : undefined;
};
const versionAt = (commit: string) =>
  versionOf(git("show", `${commit}:package.json`), "package.json", commit);

const refuse = (problem: string): never => {
  console.error(`pre-commit: ${problem}`);
  process.exit(1);
};

// A ref that doesn't exist exits 1; any other failure is git's, and says so.
const has = (ref: string) => {
  const result = spawnSync("git", ["rev-parse", "--verify", "--quiet", ref], {
    encoding: "utf8",
  });
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  return refuse(
    `git rev-parse ${ref} failed: ${result.stderr.trim() || String(result.error)}`
  );
};

if (has("HEAD") && has("origin/main")) {
  try {
    const base = git("merge-base", "HEAD", "origin/main");
    if (base === undefined) {
      throw new Error("HEAD and origin/main share no commit");
    }
    const problem = stagedVersionProblem(
      {
        began: versionAt(base),
        main: versionAt("origin/main"),
      },
      versionOf(git("show", ":package.json"), "package.json", "the index")
    );
    if (problem) refuse(problem);
  } catch (error: unknown) {
    refuse(errorMessage(error));
  }
}
