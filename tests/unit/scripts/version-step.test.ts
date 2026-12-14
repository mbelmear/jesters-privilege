/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot, scriptsDir } from "../../paths";
import { env, git, throwawayWorktree } from "../../throwaway-repo";

const script = join(scriptsDir, "version-step.ts");

describe("the pre-commit check of the staged version", () => {
  let repo: ReturnType<typeof throwawayWorktree>;
  const write = (dir: string, version: string) =>
    writeFileSync(
      join(dir, "package.json"),
      `${JSON.stringify({ version })}\n`
    );
  const stage = (version: string) => {
    write(repo.worktree, version);
    git(repo.worktree, "add", "package.json");
  };
  const commit = (dir: string, message: string) =>
    git(dir, "commit", "--quiet", "-am", message);
  // origin/main as a fetch leaves it: main's tip, seen from the worktree.
  const fetchMain = () =>
    git(repo.worktree, "update-ref", "refs/remotes/origin/main", "main");
  const check = () =>
    spawnSync(join(repoRoot, "node_modules/.bin/tsx"), [script], {
      cwd: repo.worktree,
      env,
      encoding: "utf8",
    });

  beforeEach(() => {
    repo = throwawayWorktree("version-step-", (main) => write(main, "1.0.0"));
    fetchMain();
  });

  afterEach(() => repo.remove());

  it("passes a version one step above where the branch began", () => {
    stage("1.0.1");
    expect(check()).toMatchObject({ status: 0, stderr: "" });
  });

  it("stops a second bump, saying the command to set one step", () => {
    stage("1.0.1");
    commit(repo.worktree, "bump");
    stage("1.0.2");
    const result = check();
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      "pre-commit: found more than one step from 1.0.0, where this branch began, to 1.0.2; run npm version <1.0.1|1.1.0|2.0.0> --no-git-tag-version\n"
    );
  });

  it("passes a merge of main two steps on, resolved to main's version", () => {
    stage("1.0.1");
    commit(repo.worktree, "bump");
    write(repo.main, "1.0.2");
    commit(repo.main, "two PRs merged");
    fetchMain();
    const merge = spawnSync("git", ["merge", "--quiet", "origin/main"], {
      cwd: repo.worktree,
      env,
    });
    expect(merge.status).toBe(1); // a conflict on the version
    stage("1.0.2");
    expect(check()).toMatchObject({ status: 0, stderr: "" });
  });

  it("stops a second bump that arrives by merging another branch", () => {
    stage("1.0.1");
    commit(repo.worktree, "bump");
    git(repo.main, "switch", "--quiet", "-c", "sibling");
    write(repo.main, "1.0.1");
    commit(repo.main, "the sibling's bump");
    git(repo.worktree, "merge", "--quiet", "sibling");
    stage("1.0.2");
    expect(check().status).toBe(1);
  });

  it("refuses a branch that shares no commit with origin/main", () => {
    const tree = git(repo.worktree, "hash-object", "-t", "tree", "/dev/null");
    const orphan = git(repo.worktree, "commit-tree", tree, "-m", "elsewhere");
    git(repo.worktree, "update-ref", "refs/remotes/origin/main", orphan);
    stage("1.0.1");
    expect(check().stderr).toBe(
      "pre-commit: HEAD and origin/main share no commit\n"
    );
  });

  it("refuses a staged package.json that isn't JSON", () => {
    // Only the index: Node reads the working tree's package.json to run tsx.
    writeFileSync(join(repo.worktree, "package.json"), "{");
    git(repo.worktree, "add", "package.json");
    write(repo.worktree, "1.0.0");
    const result = check();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(
      /^pre-commit: package\.json at the index isn't JSON: /
    );
  });

  it("says nothing without an origin/main to count from", () => {
    git(repo.worktree, "update-ref", "-d", "refs/remotes/origin/main");
    stage("1.0.5");
    expect(check()).toMatchObject({ status: 0, stderr: "" });
  });
});
