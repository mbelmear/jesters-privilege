// A throwaway origin with main, and a clone on a PR's branch `ticket`, one
// commit ahead and pushed, for the PR gate's tests. GitHub (FakeGitHub) shows
// that commit as the PR's head, open, with every check passed and its preview
// skipped, unless a test says otherwise. Importing it removes each one after
// every test.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeGitHub } from "@/lib/pr-gate/fake-github";
import { fakeClock } from "@/lib/pr-gate/waits";
import { localGit } from "../../../../scripts/pr-gate-git";
import { scriptsDir } from "../../../paths";
import { env, git } from "../../../throwaway-repo";

export { env, git };

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * package.json and package-lock.json at `version`, cut down to the fields the
 * gate reads beside one each version mustn't touch. The lockfile's version
 * may differ, as when a hand edit missed it.
 */
export function packageFiles(version: string, lockVersion = version) {
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  return {
    "package.json": json({
      name: "jesters-privilege",
      version,
      private: true,
      dependencies: { next: "16.0.0" },
    }),
    "package-lock.json": json({
      name: "jesters-privilege",
      version: lockVersion,
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": {
          name: "jesters-privilege",
          version: lockVersion,
          dependencies: { next: "16.0.0" },
        },
      },
    }),
  };
}

/** Made up, in the form of the comment `npm run review-passed` posts. */
export const passedAt = (sha: string) => `Code review: passed at ${sha}`;

/** Made up, in the form of the deploy workflow's comment, naming the commit its preview is built from. */
export const previewOf = (sha: string) =>
  `<!-- deploy-preview -->\n**Preview:** https://pr-7.example.workers.dev\n\nBuilt from ${sha}.`;

export function throwawayPr(prefix: string) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  const origin = join(root, "origin.git");
  const dir = join(root, "clone");
  git(root, "init", "--quiet", "--bare", "--initial-branch=main", origin);
  git(root, "clone", "--quiet", origin, dir);
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "commit.gpgsign", "false");
  /** Commits each file's text on the branch checked out, returning its SHA. */
  const commitFiles = (files: Record<string, string>, message: string) => {
    for (const [file, text] of Object.entries(files)) {
      writeFileSync(join(dir, file), text);
    }
    git(dir, "add", "-A");
    git(dir, "commit", "--quiet", "-m", message);
    return git(dir, "rev-parse", "HEAD");
  };
  /** Commits `text` to `file` on the branch checked out, returning its SHA. */
  const commit = (file: string, text: string, message: string) =>
    commitFiles({ [file]: text }, message);
  // Main at 1.0.0; the ticket bumps it a patch, as every PR does (#338).
  commitFiles(
    { "deploy.md": "top\nmiddle\nbottom\n", ...packageFiles("1.0.0") },
    "Main"
  );
  git(dir, "push", "--quiet", "origin", "main");
  git(dir, "switch", "--quiet", "-c", "ticket");
  const head = commitFiles(
    { "ticket.md": "the ticket\n", ...packageFiles("1.0.1") },
    "Ticket"
  );
  git(dir, "push", "--quiet", "origin", "ticket");

  // Made up: the PR and its checks, but for the head, which is the clone's.
  const github = new FakeGitHub({ state: "OPEN", branch: "ticket", head });
  github.checkList = [
    { name: "Lint workflows", state: "pass", link: "" },
    { name: "Preview URL", state: "skipping", link: "" },
  ];
  const clock = fakeClock();
  const out: string[] = [];
  const err: string[] = [];
  const gate = {
    github,
    git: localGit(dir, join(scriptsDir, "fetch.sh"), env),
    clock,
    out: (line: string) => out.push(line),
    err: (line: string) => err.push(line),
  };
  return { dir, head, github, clock, out, err, gate, commit, commitFiles };
}

/** Commits to main on origin, then returns to `ticket`. */
export function mainGains(
  t: ReturnType<typeof throwawayPr>,
  file: string,
  text: string
) {
  git(t.dir, "switch", "--quiet", "main");
  t.commit(file, text, "On main");
  git(t.dir, "push", "--quiet", "origin", "main");
  git(t.dir, "switch", "--quiet", "ticket");
}
