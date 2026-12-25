/**
 * @jest-environment node
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scriptsDir } from "../../paths";

const script = join(scriptsDir, "docs-only.sh");

// Git run from a hook inherits GIT_DIR and GIT_INDEX_FILE, which point every
// git command at the real repository (merge-holds-branch.test.ts tells that
// story), so every git here drops them.
const env = { ...process.env };
for (const name of Object.keys(env)) {
  if (name.startsWith("GIT_")) delete env[name];
}

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "docs-only-"));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: dir, env, encoding: "utf8" }).trim();
  git("init", "--quiet", "--initial-branch=main");
  // Refuse to go on anywhere but the throwaway repo.
  if (!git("rev-parse", "--absolute-git-dir").startsWith(realpathSync(dir))) {
    throw new Error(`git isn't working in ${dir}`);
  }
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false");
  const write = (file: string) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), `${file} at ${Math.random()}\n`);
  };
  const commit = (...files: string[]) => {
    files.forEach(write);
    git("add", "-A");
    git("commit", "--quiet", "--allow-empty", "-m", "change");
    return git("rev-parse", "HEAD");
  };
  const docsOnly = (base: string, head: string) =>
    spawnSync("bash", [script, base, head], {
      cwd: dir,
      env,
      encoding: "utf8",
    });
  return { dir, git, commit, docsOnly };
}

describe("docs-only", () => {
  let r: ReturnType<typeof repo>;
  let base: string;
  beforeEach(() => {
    r = repo();
    base = r.commit("start.txt");
  });
  afterEach(() => {
    rmSync(r.dir, { recursive: true, force: true });
  });

  it("says true for a change under docs/ and to top-level Markdown", () => {
    const head = r.commit("docs/agents/notes.md", "docs/plan.txt", "AGENTS.md");

    const result = r.docsOnly(base, head);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe("true\n");
  });

  it.each([
    ["anything else", ["src/app/page.tsx"]],
    ["a change that also touches docs", ["docs/plan.md", "src/app/page.tsx"]],
    ["Markdown below the top level", ["src/content/notes.md"]],
    ["a workflow", [".github/workflows/ci.yml"]],
    ["a folder whose name starts with docs", ["docs-site/index.html"]],
    ["a top-level file that isn't Markdown", ["next.config.ts"]],
    ["a name git quotes, which is simply a full run", ["docs/café.md"]],
  ])("says false for %s", (_, files) => {
    const head = r.commit(...files);

    const result = r.docsOnly(base, head);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe("false\n");
  });

  describe("with package.json and its lockfile", () => {
    const save = (file: string, value: unknown) =>
      writeFileSync(join(r.dir, file), JSON.stringify(value, null, 2));
    // `more` is spread over package.json, `lodash` is the locked dependency's
    // version, as npm version leaves both files.
    const saveVersion = (version: string, more = {}, lodash = "4.17.21") => {
      save("package.json", { name: "site", version, ...more });
      save("package-lock.json", {
        name: "site",
        version,
        packages: {
          "": { name: "site", version },
          "node_modules/lodash": { version: lodash },
        },
      });
    };
    beforeEach(() => {
      saveVersion("1.0.0");
      base = r.commit();
    });

    it("says true for docs and the version bump every PR makes", () => {
      saveVersion("1.0.1");
      const head = r.commit("docs/plan.md");

      const result = r.docsOnly(base, head);

      expect(result.status).toBe(0);
      expect(result.stdout).toBe("true\n");
    });

    it.each([
      [
        "package.json changes more than its version",
        () => saveVersion("1.0.1", { scripts: { build: "next build" } }),
      ],
      [
        "the lockfile changes a dependency's version",
        () => saveVersion("1.0.1", {}, "4.17.22"),
      ],
      [
        "a version file is deleted",
        () => rmSync(join(r.dir, "package-lock.json")),
      ],
      [
        "a version file stops being JSON",
        () => writeFileSync(join(r.dir, "package.json"), "{"),
      ],
      [
        "code changes beside the version",
        () => {
          saveVersion("1.0.1");
          writeFileSync(join(r.dir, "next.config.ts"), "");
        },
      ],
    ])("says false when %s", (_, change) => {
      change();
      const head = r.commit("docs/plan.md");

      const result = r.docsOnly(base, head);

      expect(result.status).toBe(0);
      expect(result.stdout).toBe("false\n");
    });
  });

  it("says false for a file moved from elsewhere into docs/", () => {
    const code = r.commit("src/lib/feed.ts");
    mkdirSync(join(r.dir, "docs"));
    renameSync(join(r.dir, "src/lib/feed.ts"), join(r.dir, "docs/feed.ts"));
    const head = r.commit();

    const result = r.docsOnly(code, head);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe("false\n");
  });

  it("says false when nothing differs, so a surprise runs every job", () => {
    const result = r.docsOnly(base, base);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe("false\n");
  });

  it("fails, printing no answer, when git can't read a commit", () => {
    const result = r.docsOnly(base, "no-such-commit");

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
  });
});
