/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localGit } from "../../../scripts/pr-gate-git";
import { packageFiles } from "../../package-files";
import { scriptsDir } from "../../paths";

// localGit, the PR gate's Git. Whether a review carries over to a PR's head
// (sinceReview, src/lib/pr-gate/git.ts) runs here by git in a throwaway repo.
// These cases held the shell script merge ran to the same reading until both
// were deleted (#262).

// Git run from a hook inherits GIT_DIR and GIT_INDEX_FILE, which point every
// git command at the real repository (merge-holds-branch.test.ts tells that
// story), so every git here drops them.
const env = { ...process.env };
for (const name of Object.keys(env)) {
  if (name.startsWith("GIT_")) delete env[name];
}

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "since-review-"));
  const git = (...args: string[]) =>
    // Piped, so a merge's chatter on stderr ("Automatic merge went well")
    // stays out of every test run; a failed git still throws with it.
    execFileSync("git", args, {
      cwd: dir,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  git("init", "--quiet", "--initial-branch=main");
  // Refuse to go on anywhere but the throwaway repo.
  if (!git("rev-parse", "--absolute-git-dir").startsWith(realpathSync(dir))) {
    throw new Error(`git isn't working in ${dir}`);
  }
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false");
  const commit = (file: string, text: string, message: string) =>
    commitFiles({ [file]: text }, message);
  const commitFiles = (files: Record<string, string>, message: string) => {
    for (const [file, text] of Object.entries(files)) {
      writeFileSync(join(dir, file), text);
    }
    git("add", "-A");
    git("commit", "--quiet", "-m", message);
    return git("rev-parse", "HEAD");
  };
  // The gate's reading, against main as origin/main.
  const gate = localGit(dir, join(scriptsDir, "fetch.sh"), env);
  const carries = (reviewed: string, head: string) => {
    git("update-ref", "refs/remotes/origin/main", "main");
    return gate.sinceReview(reviewed, head) === "clean merges";
  };
  return { dir, git, commit, commitFiles, carries };
}

const lines = "one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\n";

describe("localGit's sinceReview", () => {
  let r: ReturnType<typeof repo>;
  let reviewed: string;
  beforeEach(() => {
    r = repo();
    r.commitFiles({ "page.tsx": lines, ...packageFiles("1.0.0") }, "base");
    r.git("switch", "--quiet", "-c", "pr");
    reviewed = r.commitFiles(
      { "page.tsx": lines.replace("one", "ONE"), ...packageFiles("1.0.1") },
      "the PR"
    );
  });
  afterEach(() => {
    rmSync(r.dir, { recursive: true, force: true });
  });

  const onMain = (file: string, text: string) => onMainFiles({ [file]: text });
  const onMainFiles = (files: Record<string, string>) => {
    r.git("switch", "--quiet", "main");
    r.commitFiles(files, "on main");
    r.git("switch", "--quiet", "pr");
  };
  const bump = (version: string, options?: { next?: string }) =>
    r.commitFiles(packageFiles(version, options), `bump to ${version}`);

  it("carries a review over a clean merge of main in other files", () => {
    onMain("other.md", "other\n");
    r.git("merge", "--quiet", "--no-edit", "main");
    expect(r.carries(reviewed, r.git("rev-parse", "HEAD"))).toBe(true);
  });

  it("still carries it once main has moved on past the merge", () => {
    onMain("other.md", "other\n");
    r.git("merge", "--quiet", "--no-edit", "main");
    const head = r.git("rev-parse", "HEAD");
    onMain("later.md", "later\n");
    expect(r.carries(reviewed, head)).toBe(true);
  });

  it("refuses a commit of the PR's own after the review", () => {
    onMain("other.md", "other\n");
    r.git("merge", "--quiet", "--no-edit", "main");
    expect(
      r.carries(reviewed, r.commit("other.md", "changed\n", "a fix"))
    ).toBe(false);
  });

  it("refuses a merge that brings main's change to one of the PR's files", () => {
    onMain("page.tsx", lines.replace("nine", "NINE"));
    r.git("merge", "--quiet", "--no-edit", "main");
    expect(r.carries(reviewed, r.git("rev-parse", "HEAD"))).toBe(false);
  });

  it("refuses a merge commit that adds a change of its own", () => {
    onMain("other.md", "other\n");
    r.git("merge", "--quiet", "--no-commit", "main");
    writeFileSync(join(r.dir, "smuggled.md"), "smuggled\n");
    r.git("add", "-A");
    r.git("commit", "--quiet", "--no-edit");
    expect(r.carries(reviewed, r.git("rev-parse", "HEAD"))).toBe(false);
  });

  it("refuses a merge of a branch other than main", () => {
    r.git("switch", "--quiet", "-c", "elsewhere", "main");
    r.commit("elsewhere.md", "elsewhere\n", "not on main");
    r.git("switch", "--quiet", "pr");
    r.git("merge", "--quiet", "--no-edit", "elsewhere");
    expect(r.carries(reviewed, r.git("rev-parse", "HEAD"))).toBe(false);
  });

  // Every PR bumps the version (#338), so another PR's merge moves main's
  // version too, and the PR re-bumps past it: that costs no review.
  describe("a version bump", () => {
    it("carries a review over a commit that changes only the version", () => {
      expect(r.carries(reviewed, bump("1.1.0"))).toBe(true);
    });

    it("carries it over main's bump merged cleanly, then a re-bump past it", () => {
      onMainFiles({ "other.md": "other\n", ...packageFiles("1.0.1") });
      r.git("merge", "--quiet", "--no-edit", "main");
      expect(r.carries(reviewed, bump("1.0.2"))).toBe(true);
    });

    it("carries it over a merge that resolves main's bump, then a re-bump", () => {
      onMainFiles({ "other.md": "other\n", ...packageFiles("1.1.0") });
      // Both sides changed the version line, so the merge stops there.
      expect(() => r.git("merge", "--quiet", "--no-edit", "main")).toThrow();
      r.git("checkout", "--theirs", "package.json", "package-lock.json");
      r.git("add", "-A");
      r.git("commit", "--quiet", "--no-edit");
      expect(r.carries(reviewed, bump("1.1.1"))).toBe(true);
    });

    it("refuses one that changes a dependency too", () => {
      expect(r.carries(reviewed, bump("1.0.2", { next: "16.0.1" }))).toBe(
        false
      );
    });

    it("refuses one that changes a locked dependency's version", () => {
      const head = r.commitFiles(
        packageFiles("1.0.2", { locked: "16.0.1" }),
        "bump and a lockfile update"
      );
      expect(r.carries(reviewed, head)).toBe(false);
    });

    it("refuses one that changes another file too", () => {
      const head = r.commitFiles(
        { "other.md": "other\n", ...packageFiles("1.0.2") },
        "bump and more"
      );
      expect(r.carries(reviewed, head)).toBe(false);
    });

    it("refuses a merge that brings main's change to a dependency the PR changes", () => {
      const ownDependency = r.commitFiles(
        packageFiles("1.0.1", { next: "16.0.1" }),
        "the PR's dependency"
      );
      onMainFiles(packageFiles("1.0.0", { next: "16.0.2" }));
      expect(() => r.git("merge", "--quiet", "--no-edit", "main")).toThrow();
      r.git("checkout", "--theirs", "package.json", "package-lock.json");
      r.git("add", "-A");
      r.git("commit", "--quiet", "--no-edit");
      expect(r.carries(ownDependency, bump("1.0.1", { next: "16.0.2" }))).toBe(
        false
      );
    });
  });

  describe("fileAt", () => {
    const gitHere = () => localGit(r.dir, join(scriptsDir, "fetch.sh"), env);

    it("reads a file at a commit, and nothing for a path it hasn't", () => {
      expect(gitHere().fileAt(reviewed, "page.tsx")).toContain("ONE");
      expect(gitHere().fileAt(reviewed, "nowhere.md")).toBeUndefined();
    });

    // Undefined for a failed read would let two failed reads compare equal,
    // and carry a review over a bump nobody read.
    it("throws, naming the read, when git can't read the commit", () => {
      expect(() => gitHere().fileAt("0".repeat(40), "package.json")).toThrow(
        /^git ls-tree --name-only 0{40} -- package.json failed in .*: fatal: not a tree object$/
      );
    });
  });

  describe("leftMainAt", () => {
    it("throws, naming the read, when git can't say", () => {
      const git = localGit(r.dir, join(scriptsDir, "fetch.sh"), env);
      expect(() => git.leftMainAt("no-such-commit")).toThrow(
        /^git merge-base no-such-commit origin\/main failed in /
      );
    });
  });

  it("refuses a head the reviewed commit isn't part of, as after a rebase", () => {
    onMain("other.md", "other\n");
    r.git("rebase", "--quiet", "main");
    expect(r.carries(reviewed, r.git("rev-parse", "HEAD"))).toBe(false);
  });
});

// The rest of localGit runs in tests/unit/lib/pr-gate/pr-status.test.ts,
// against a throwaway origin.
describe("localGit", () => {
  it("says which command failed where, outside a checkout", () => {
    const dir = mkdtempSync(join(tmpdir(), "pr-gate-git-"));
    const outside: NodeJS.ProcessEnv = {
      ...process.env,
      GIT_CEILING_DIRECTORIES: tmpdir(),
    };
    for (const name of Object.keys(outside)) {
      if (name.startsWith("GIT_") && name !== "GIT_CEILING_DIRECTORIES") {
        delete outside[name];
      }
    }
    try {
      const git = localGit(dir, join(scriptsDir, "fetch.sh"), outside);

      expect(git.branch()).toBeUndefined();
      expect(() => git.head()).toThrow(
        new RegExp(
          `^git rev-parse HEAD failed in ${dir}: .*not a git repository`
        )
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
