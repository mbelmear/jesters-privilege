// Throwaway git repositories for tests that run git or a script that does.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * This process's environment without GIT_*. A git commit hook sets GIT_DIR and
 * GIT_INDEX_FILE, which point every git command at the real repository
 * (tests/unit/scripts/merge-holds-branch.test.ts tells that story), so a test
 * runs git, and any script that runs git, with this.
 */
export const env = { ...process.env };
for (const name of Object.keys(env)) {
  if (name.startsWith("GIT_")) delete env[name];
}

export const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

/**
 * A main checkout holding what `fill` writes there, committed, and a ticket's
 * worktree of it, side by side in `root`, which is in neither. `remove`
 * deletes all three.
 */
export function throwawayWorktree(
  prefix: string,
  fill: (main: string) => void
) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  const main = join(root, "main");
  const worktree = join(root, "jp-1");
  mkdirSync(main);
  git(main, "init", "--quiet", "--initial-branch=main");
  git(main, "config", "user.email", "test@example.com");
  git(main, "config", "user.name", "Test");
  git(main, "config", "commit.gpgsign", "false");
  fill(main);
  git(main, "add", "-A");
  git(main, "commit", "--quiet", "-m", "first");
  git(main, "worktree", "add", "--quiet", "-b", "ticket", worktree);
  const remove = () => rmSync(root, { recursive: true, force: true });
  return { root, main, worktree, remove };
}
