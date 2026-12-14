// Every PR bumps the site's version one step above main's, so every merge to
// main has its own, and Deploy tags it from package.json after the merge
// (#338; ADR 0005; docs/deploy.md, Versions). The PR gate check refuses any
// other version, and a lockfile that disagrees with package.json.
import { errorMessage } from "../download";
import type { Git } from "./git";
import { refusing, type Action } from "./snapshot";

type Parts = [number, number, number];

const parse = (version: string): Parts | undefined => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match
    ? [Number(match[1]), Number(match[2]), Number(match[3])]
    : undefined;
};

/** The three versions one step above `version`: patch, minor and major. */
export function nextSteps([major, minor, patch]: Parts): string[] {
  return [
    `${major}.${minor}.${patch + 1}`,
    `${major}.${minor + 1}.0`,
    `${major + 1}.0.0`,
  ];
}

/** What going from main's version to the PR's is, when it isn't one step. */
function foundStep(main: Parts, pr: string): string | undefined {
  const parts = parse(pr);
  if (!parts) return "no version x.y.z";
  if (nextSteps(main).includes(pr)) return undefined;
  const order = parts.findIndex((part, i) => part !== main[i]);
  if (order === -1) return "no step";
  return (parts[order] ?? 0) < (main[order] ?? 0)
    ? "a step down"
    : "more than one step";
}

/** The command that sets a version one step above `parts`. */
const stepCommand = (parts: Parts) =>
  `run npm version <${nextSteps(parts).join("|")}> --no-git-tag-version`;

/**
 * What is wrong with a staged version, with the command to fix it, or
 * undefined when it is, or is one step above, any of `starts`: the version
 * where the branch began, main's, and while a merge is under way the merged
 * commit's, so taking main's version in a merge passes. The pre-commit hook
 * runs it (scripts/version-step.ts), so a second bump stops at the commit
 * rather than at the PR gate. The message counts from the first start.
 */
export function stagedVersionProblem(
  starts: string[],
  staged: string
): string | undefined {
  const parsed = starts.map((start) => {
    const parts = parse(start);
    if (!parts) throw new Error(`the version ${start} isn't x.y.z`);
    return parts;
  });
  const found = parsed.map((parts) => foundStep(parts, staged));
  if (found.some((step) => step === undefined || step === "no step")) {
    return undefined;
  }
  const [first] = parsed;
  if (!first) throw new Error("no version to count a step from");
  return `found ${found[0]} from ${starts[0]}, where this branch began, to ${staged}; ${stepCommand(first)}`;
}

/** The version a package.json or package-lock.json names at its top. */
export function versionOf(text: string | undefined, file: string, at: string) {
  if (text === undefined) throw new Error(`${at} has no ${file}`);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error: unknown) {
    throw new Error(`${file} at ${at} isn't JSON: ${errorMessage(error)}`);
  }
  const version =
    typeof value === "object" && value !== null && "version" in value
      ? value.version
      : undefined;
  if (typeof version !== "string") {
    throw new Error(`${file} at ${at} has no version`);
  }
  return version;
}

/**
 * Returns the PR's version when it is one step above main's and the lockfile
 * agrees; otherwise refuses, saying what it found and the command to fix it.
 * Fetches main and the head first: the gate's fresh clone has neither.
 */
export function requireVersionStep(
  pr: number,
  head: string,
  action: Action,
  git: Git
): string {
  if (!git.fetch(head)) throw new Error(`couldn't fetch main and ${head}`);
  const read = (commit: string, file: string) =>
    versionOf(git.fileAt(commit, file), file, commit);
  const main = read("origin/main", "package.json");
  const version = read(head, "package.json");
  const lock = read(head, "package-lock.json");
  const mainParts = parse(main);
  if (!mainParts) throw new Error(`main's version ${main} isn't x.y.z`);
  const found = foundStep(mainParts, version);
  if (found) {
    throw refusing(
      action,
      pr,
      `found ${found} from main's ${main} to ${version}; ${stepCommand(mainParts)}`,
      "Patch for fixes, copy, tests, CI, docs and dependencies; minor for something new a visitor can use; major only when Michael picks it.",
      "Commit package.json and package-lock.json, then push (docs/deploy.md, Versions)."
    );
  }
  if (lock !== version) {
    throw refusing(
      action,
      pr,
      `package-lock.json is at ${lock}, but package.json at ${version}; run npm install --package-lock-only`
    );
  }
  return version;
}
