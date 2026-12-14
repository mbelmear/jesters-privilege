// Run by the pre-commit hook: refuses a staged package.json whose version is
// more than one step, or a step down, from the version this branch began at
// (its merge-base with origin/main). The PR gate holds the full rule
// (src/lib/pr-gate/version-step.ts; docs/deploy.md, Versions); this catches a
// second `npm version` at the commit. Without origin/main it says nothing.
import { spawnSync } from "node:child_process";
import { stagedVersionProblem } from "../src/lib/pr-gate/version-step";

const git = (...args: string[]) => {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : undefined;
};
const versionIn = (text: string | undefined) => {
  try {
    const value: unknown = JSON.parse(text ?? "");
    return typeof value === "object" && value !== null && "version" in value
      ? String(value.version)
      : undefined;
  } catch {
    return undefined;
  }
};

const base = git("merge-base", "HEAD", "origin/main");
const began = base && versionIn(git("show", `${base}:package.json`));
const staged = versionIn(git("show", ":package.json"));
const problem = began && staged && stagedVersionProblem(began, staged);
if (problem) {
  console.error(`pre-commit: ${problem}`);
  process.exit(1);
}
