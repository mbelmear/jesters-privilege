/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { scriptsDir } from "../../paths";
import { env, git } from "../../throwaway-repo";

describe("build-main.sh", () => {
  let root: string;
  const script = join(scriptsDir, "build-main.sh");
  const commit = (cwd: string, message: string) =>
    git(
      cwd,
      "-c",
      "user.email=test@example.com",
      "-c",
      "user.name=Test",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--quiet",
      "--allow-empty",
      "-m",
      message
    );

  // origin, a main checkout cloned from it, and a ticket's worktree of that
  // checkout on a branch with a commit main doesn't have. npm is a stand-in
  // that logs where it ran, what it was asked, and the FEED it saw.
  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "build-main-")));
    const bin = join(root, "bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "npm"),
      `#!/bin/sh\necho "$(pwd) $* FEED=$FEED" >> "${join(root, "npm.log")}"\n`,
      { mode: 0o755 }
    );
    const origin = join(root, "origin");
    mkdirSync(origin);
    git(origin, "init", "--quiet", "--initial-branch=main");
    commit(origin, "on main");
    git(root, "clone", "--quiet", origin, join(root, "checkout"));
    const ticket = join(root, "jp-7");
    git(
      join(root, "checkout"),
      "worktree",
      "add",
      "--quiet",
      "-b",
      "t",
      ticket
    );
    commit(ticket, "on the ticket");
    mkdirSync(join(ticket, "public", "images"), { recursive: true });
    writeFileSync(join(ticket, "public", "images", "a.avif"), "made");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const run = (feed?: string) =>
    spawnSync("bash", [script], {
      cwd: join(root, "jp-7"),
      env: {
        ...env,
        PATH: `${join(root, "bin")}${delimiter}${env.PATH}`,
        ...(feed ? { FEED: feed } : {}),
      },
      encoding: "utf8",
    });

  it("builds origin/main beside the main checkout, named for the ticket, with its images and FEED", () => {
    const built = join(root, "jp-7-main");

    const result = run("live");

    expect(result.status).toBe(0);
    expect(git(built, "log", "--format=%s")).toBe("on main");
    expect(readFileSync(join(built, "public/images/a.avif"), "utf8")).toBe(
      "made"
    );
    expect(readFileSync(join(root, "npm.log"), "utf8")).toBe(
      `${built} ci --no-audit --no-fund FEED=live\n` +
        `${built} run build FEED=live\n`
    );
    // Saved in the ticket's worktree, which removing the build leaves alone.
    expect(result.stdout).toContain(
      `npm run screenshots -- <path> ${join(root, "jp-7")}/.screenshots/before/`
    );
    expect(result.stdout).toContain(`git worktree remove --force ${built}`);
  });

  it("refuses when the folder is already there, building nothing", () => {
    mkdirSync(join(root, "jp-7-main"));

    const result = run();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("git worktree remove --force");
    expect(existsSync(join(root, "npm.log"))).toBe(false);
  });
});
