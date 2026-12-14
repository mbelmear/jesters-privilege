// Run by the pre-commit hook: refuses a staged package.json it can't read,
// or whose version isn't x.y.z, or is more than one step, or a step down, from
// every version the branch could count from (stagedVersionProblem in
// src/lib/pr-gate/version-step.ts): its merge-base with origin/main,
// origin/main itself, and during a merge the merged commit. The PR gate holds
// the full rule (docs/deploy.md, Versions); this catches a second
// `npm version` at the commit. Before the first commit, or without
// origin/main, there is nothing to count from, so it passes, and the PR gate
// still checks the PR. The import is relative because the tests run this from
// a throwaway repo, where tsx finds no "@/" alias.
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

const refuse = (problem: string) => {
  console.error(`pre-commit: ${problem}`);
  process.exit(1);
};

const base = git("merge-base", "HEAD", "origin/main");
if (base !== undefined) {
  try {
    const merging = git("rev-parse", "--verify", "--quiet", "MERGE_HEAD");
    const starts = [base, "origin/main", ...(merging ? [merging] : [])].map(
      versionAt
    );
    const staged = versionOf(
      git("show", ":package.json"),
      "package.json",
      "the index"
    );
    const problem = stagedVersionProblem(starts, staged);
    if (problem) refuse(problem);
  } catch (error: unknown) {
    refuse(errorMessage(error));
  }
}
