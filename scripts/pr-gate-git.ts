// The PR gate's Git (src/lib/pr-gate/git.ts), run in a checkout.
import { spawnSync } from "node:child_process";
import { errorMessage } from "@/lib/download";
import type { Git } from "@/lib/pr-gate/git";

// The files a version bump changes (#338): npm version sets the version in
// both, and package-lock.json's root package too.
const VERSION_FILES = ["package.json", "package-lock.json"];

/**
 * A package.json or package-lock.json with the site's version taken out (its
 * top `version`, and the lockfile's root package's), so two that differ only
 * there read the same. A dependency's version stays. "" for a file that isn't
 * there, and the text as it is for one that isn't JSON.
 */
function withoutVersion(text: string | undefined): string {
  if (text === undefined) return "";
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return text;
  }
  const dropVersion = (object: unknown) => {
    if (typeof object === "object" && object !== null && "version" in object) {
      delete object.version;
    }
  };
  dropVersion(value);
  if (typeof value === "object" && value !== null && "packages" in value) {
    const { packages } = value;
    if (typeof packages === "object" && packages !== null && "" in packages) {
      dropVersion(packages[""]);
    }
  }
  return JSON.stringify(value);
}

/**
 * Git in `dir`, fetching through scripts/fetch.sh, which waits out another
 * session's fetch. Given `err`, the fetch and sinceReview say there what git
 * printed on stderr, as the shell scripts they replace let git print it;
 * without it, git's own errors stay unsaid.
 */
export function localGit(
  dir: string,
  fetchScript: string,
  env: NodeJS.ProcessEnv = process.env,
  err?: (line: string) => void
): Git {
  const run = (file: string, args: string[]) =>
    spawnSync(file, args, { cwd: dir, env, encoding: "utf8" });
  /** As run, saying what it printed on stderr. */
  const loud = (file: string, args: string[]) => {
    const result = run(file, args);
    if (err && result.stderr) {
      result.stderr.replace(/\n$/, "").split("\n").forEach(err);
    }
    return result;
  };
  const has = (commit: string) =>
    run("git", ["cat-file", "-e", `${commit}^{commit}`]).status === 0;
  const fetch = (head: string) =>
    loud(fetchScript, ["--quiet", "origin", "main", head]).status === 0;
  const isAncestor = (ancestor: string, commit: string) =>
    run("git", ["merge-base", "--is-ancestor", ancestor, commit]).status === 0;
  /**
   * git's output, or an error naming the command, where, and git's first line.
   */
  const read = (args: string[]) => {
    const result = run("git", args);
    if (result.status === 0) return result.stdout;
    const said = result.error?.message ?? result.stderr.split("\n")[0];
    throw new Error(`git ${args.join(" ")} failed in ${dir}: ${said}`);
  };
  const fileAt = (commit: string, path: string) =>
    // ls-tree lists nothing for a path the commit hasn't, and fails only
    // when it can't read the commit, which `git show` can't tell apart.
    read(["ls-tree", "--name-only", commit, "--", path])
      ? read(["show", `${commit}:${path}`])
      : undefined;
  /** Whether `from` and `to` hold `path` alike but for its versions. */
  const sameButVersion = (from: string, to: string, path: string) =>
    withoutVersion(fileAt(from, path)) === withoutVersion(fileAt(to, path));
  /**
   * What `commit` changes since it left main, blob by blob, but for the
   * versions in VERSION_FILES, which every PR bumps; undefined if git failed.
   */
  const changes = (commit: string, main: string) => {
    const base = loud("git", ["merge-base", commit, main]);
    if (base.status !== 0) return undefined;
    const from = base.stdout.trim();
    const diff = loud("git", [
      "diff",
      "--raw",
      "--no-renames",
      "--abbrev=40",
      from,
      commit,
    ]);
    if (diff.status !== 0) return undefined;
    const lines = diff.stdout
      .split("\n")
      .filter((line) => !VERSION_FILES.includes(line.split("\t")[1] ?? ""));
    for (const path of VERSION_FILES) {
      if (!sameButVersion(from, commit, path)) {
        lines.push(
          `${path}\t${withoutVersion(fileAt(from, path))}\t${withoutVersion(fileAt(commit, path))}`
        );
      }
    }
    return lines.join("\n");
  };
  /**
   * Whether a commit (not a merge) changes nothing but the versions in
   * VERSION_FILES.
   */
  const onlyVersion = (commit: string) => {
    const names = loud("git", [
      "diff",
      "--name-only",
      "--no-renames",
      `${commit}^`,
      commit,
    ]);
    if (names.status !== 0) return false;
    const paths = names.stdout.split("\n").filter(Boolean);
    return paths.every(
      (path) =>
        VERSION_FILES.includes(path) &&
        sameButVersion(`${commit}^`, commit, path)
    );
  };

  return {
    branch() {
      const result = run("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
      const branch = result.stdout.trim();
      return result.status === 0 && branch !== "HEAD" ? branch : undefined;
    },
    head() {
      const result = run("git", ["rev-parse", "HEAD"]);
      if (result.status !== 0) {
        throw new Error(
          `git rev-parse HEAD failed in ${dir}: ${result.error?.message ?? result.stderr.trim()}`
        );
      }
      return result.stdout.trim();
    },
    fetch,
    fileAt,
    leftMainAt: (head) => read(["merge-base", head, "origin/main"]).trim(),
    has,
    isAncestor,
    sinceReview(reviewed, head) {
      const main = "origin/main";
      const ancestor = loud("git", [
        "merge-base",
        "--is-ancestor",
        reviewed,
        head,
      ]);
      if (ancestor.status !== 0) return "own commits";
      const own = loud("git", [
        "rev-list",
        "--no-merges",
        `${reviewed}..${head}`,
        "--not",
        main,
      ]);
      // A failed read stops here, naming the merge, so it never carries a
      // review it couldn't check.
      if (own.status !== 0) return "merge changes files";
      // A commit of the PR's own that only bumps the version keeps the
      // review (#338): another PR's merge moves main's version, and this one
      // re-bumps past it.
      const ownCommits = own.stdout.split("\n").filter(Boolean);
      // A failed read stops here too, as does a version file it couldn't
      // read (fileAt throws).
      try {
        if (!ownCommits.every(onlyVersion)) return "own commits";
        const was = changes(reviewed, main);
        if (was === undefined) return "merge changes files";
        return changes(head, main) === was
          ? "clean merges"
          : "merge changes files";
      } catch (error: unknown) {
        err?.(errorMessage(error));
        return "merge changes files";
      }
    },
    mergesCleanly(head) {
      if (!fetch(head) || !has(head) || !has("origin/main")) {
        return "unknown";
      }
      const merged = run("git", [
        "merge-tree",
        "--write-tree",
        "--quiet",
        "origin/main",
        head,
      ]).status;
      if (merged === 0) return "yes";
      return merged === 1 ? "no" : "unknown";
    },
  };
}
