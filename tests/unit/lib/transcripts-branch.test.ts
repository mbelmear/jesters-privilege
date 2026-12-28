/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  runGit,
  transcriptsBranch,
  type RunGit,
} from "@/lib/transcripts-branch";
import { startMaxedOutGitHub } from "../../maxed-out-github";
import { env, git, throwawayWorktree } from "../../throwaway-repo";

const RAW = "https%3A%2F%2Fapi.spreaker.com%2Fepisode%2F1.vtt";
// A byte order mark, Windows line ends, and no newline at the end: what git or
// a decoder might tidy away.
const TEXT =
  "\uFEFFWEBVTT\r\n\r\n00:00.000 --> 00:01.000\r\nSo Stańczyk, said\u00a0he";

// The repository the live source clones, its `transcripts` branch holding RAW.
let repo: ReturnType<typeof throwawayWorktree>;
let commit: string;
beforeEach(() => {
  repo = throwawayWorktree("transcripts-branch-", (main) =>
    writeFileSync(join(main, "README.md"), "The site")
  );
  git(repo.worktree, "checkout", "--quiet", "--orphan", "transcripts");
  git(repo.worktree, "rm", "-rf", "--quiet", ".");
  commit = save(RAW, TEXT);
});
afterEach(() => repo.remove());

function save(fileName: string, text: string): string {
  writeFileSync(join(repo.worktree, fileName), text);
  git(repo.worktree, "add", "-A");
  git(repo.worktree, "commit", "--quiet", "-m", `Save ${fileName}`);
  return git(repo.worktree, "rev-parse", "HEAD");
}

function branch({
  address = pathToFileURL(repo.main).href,
  run = runGit,
}: { address?: string; run?: RunGit } = {}) {
  const log: string[] = [];
  const cloned: string[] = [];
  const savedFile = transcriptsBranch(
    { repo: address, log: (line) => log.push(line) },
    (args) => {
      if (args[0] === "clone") cloned.push(args.at(-1) ?? "");
      return run(args);
    }
  );
  return { savedFile, log, cloned };
}

// Real git, then what `spoil` does to the clone it just made.
const spoiled =
  (spoil: (clone: string) => void): RunGit =>
  async (args) => {
    const out = await runGit(args);
    if (args[0] === "clone") spoil(args.at(-1) ?? "");
    return out;
  };

const unpack = (clone: string, pack: string) =>
  execFileSync("git", ["unpack-objects", "-q"], {
    cwd: clone,
    env,
    input: readFileSync(pack),
  });

describe("transcriptsBranch", () => {
  it("gives a saved file's text unchanged, and null for one the branch lacks", async () => {
    const { savedFile } = branch();
    expect(await savedFile(RAW)).toBe(TEXT);
    expect(await savedFile("other.vtt")).toBeNull();
  });

  it("reads every file from one commit, though the branch moves on, and logs which", async () => {
    const { savedFile, log, cloned } = branch();
    await savedFile(RAW);
    save(RAW, "WEBVTT, edited");
    save("new.vtt", "WEBVTT");
    expect(await savedFile(RAW)).toBe(TEXT);
    expect(await savedFile("new.vtt")).toBeNull();
    expect(cloned).toHaveLength(1);
    expect(log).toEqual([
      `Reading saved files from the transcripts branch at ${commit}`,
    ]);
  });

  it("clones once for files asked for together", async () => {
    const { savedFile, cloned } = branch();
    await Promise.all([savedFile(RAW), savedFile("other.vtt")]);
    expect(cloned).toHaveLength(1);
  });

  it("asks for nothing until a file is asked for", () => {
    const { cloned, log } = branch({ address: "file:///no/such/repo" });
    expect(cloned).toEqual([]);
    expect(log).toEqual([]);
  });

  it("clones into a temporary folder, and leaves nothing behind", async () => {
    const { savedFile, cloned } = branch();
    await savedFile(RAW);
    expect(cloned[0].startsWith(join(tmpdir(), "jesters-transcripts-"))).toBe(
      true
    );
    expect(existsSync(cloned[0])).toBe(false);
  });

  // Git's commit hooks set GIT_DIR, which would point the clone's reads here.
  it("reads the clone, not the repository GIT_DIR names", async () => {
    const before = process.env.GIT_DIR;
    process.env.GIT_DIR = join(repo.root, "elsewhere");
    try {
      expect(await branch().savedFile(RAW)).toBe(TEXT);
    } finally {
      if (before === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = before;
    }
  });

  it("fails, once and for every file, when GitHub answers 503", async () => {
    const github = await startMaxedOutGitHub();
    try {
      const { savedFile, cloned, log } = branch({ address: github.url });
      const problem = /^The transcripts branch can't be fetched: .*error: 503$/;
      await expect(savedFile(RAW)).rejects.toThrow(problem);
      await expect(savedFile("other.vtt")).rejects.toThrow(problem);
      expect(cloned).toHaveLength(1);
      expect(github.asked()).toBe(1);
      expect(existsSync(cloned[0])).toBe(false);
      expect(log).toEqual([]);
    } finally {
      await github.stop();
    }
  });

  it("fails when there is no such branch, rather than finding nothing saved", async () => {
    git(repo.worktree, "branch", "-m", "transcripts", "renamed");
    await expect(branch().savedFile(RAW)).rejects.toThrow(
      "The transcripts branch can't be fetched: fatal: Remote branch transcripts not found in upstream origin"
    );
  });

  it("fails when its copy is gone, rather than finding nothing saved", async () => {
    const run = spoiled((clone) => rmSync(clone, { recursive: true }));
    await expect(branch({ run }).savedFile("other.vtt")).rejects.toThrow(
      "The transcripts branch's copy can't be read: fatal: "
    );
  });

  it("names the file its copy lacks the text of, and shows none of it", async () => {
    const id = git(repo.worktree, "rev-parse", `HEAD:${RAW}`);
    // Its objects unpacked, less that file's.
    const run = spoiled((clone) => {
      const packs = join(clone, "objects/pack");
      const aside = mkdtempSync(join(realpathSync(tmpdir()), "packs-"));
      const pack = readdirSync(packs).find((name) => name.endsWith(".pack"));
      if (!pack) throw new Error("The clone has no pack");
      writeFileSync(join(aside, "pack"), readFileSync(join(packs, pack)));
      rmSync(packs, { recursive: true });
      mkdirSync(packs);
      unpack(clone, join(aside, "pack"));
      rmSync(join(clone, "objects", id.slice(0, 2), id.slice(2)));
      rmSync(aside, { recursive: true });
    });
    await expect(branch({ run }).savedFile("other.vtt")).rejects.toThrow(
      `The transcripts branch's ${RAW} can't be read at ${commit}: fatal: `
    );
  });
});
