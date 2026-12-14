/**
 * @jest-environment node
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoRoot, scriptsDir } from "../../paths";

const script = join(scriptsDir, "version-step.ts");

// Git run from a hook inherits GIT_DIR and GIT_INDEX_FILE, which point every
// git command at the real repository, so every git here drops them.
const env = { ...process.env };
for (const name of Object.keys(env)) {
  if (name.startsWith("GIT_")) delete env[name];
}

describe("the pre-commit check of the staged version", () => {
  let repo: string;
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: repo, env, encoding: "utf8" });
  const stage = (version: string) => {
    writeFileSync(join(repo, "package.json"), JSON.stringify({ version }));
    git("add", "package.json");
  };
  const check = () =>
    spawnSync(join(repoRoot, "node_modules/.bin/tsx"), [script], {
      cwd: repo,
      env,
      encoding: "utf8",
    });

  beforeEach(() => {
    repo = realpathSync(mkdtempSync(join(tmpdir(), "version-step-")));
    git("init", "--quiet");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    stage("1.0.0");
    git("commit", "--quiet", "-m", "main");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  it("passes a version one step above where the branch began", () => {
    stage("1.0.1");
    expect(check()).toMatchObject({ status: 0, stderr: "" });
  });

  it("stops a second bump, saying the command to set one step", () => {
    stage("1.0.1");
    git("commit", "--quiet", "-m", "bump");
    stage("1.0.2");
    const result = check();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "found more than one step from 1.0.0, where this branch began, to 1.0.2; run npm version <1.0.1|1.1.0|2.0.0> --no-git-tag-version"
    );
  });

  it("says nothing without an origin/main to compare with", () => {
    git("update-ref", "-d", "refs/remotes/origin/main");
    stage("1.0.5");
    expect(check()).toMatchObject({ status: 0, stderr: "" });
  });
});
