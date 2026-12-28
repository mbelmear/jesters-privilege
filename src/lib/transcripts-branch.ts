// The files saved on the `transcripts` branch, as a build reads them: the
// site's own Transcripts (ADR 0003) and the AI-written pieces (ADR 0006). A run
// clones the branch once, into a temporary folder of its own, and answers every
// file from that one commit. A branch that can't be had, or a copy with
// something missing, throws, so it's never taken for one with nothing saved:
// read file by file from raw.githubusercontent.com, GitHub's 503s published the
// site without content it had (#412). Nothing is retried.
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { errorMessage } from "./download";
import { oneLine } from "./one-line";
import type { SavedFile } from "./saved-file";

const BRANCH = "transcripts";

// Runs git and gives its output. Throws with what git said of a failure.
export type RunGit = (args: readonly string[]) => Promise<string>;

const TIMEOUT_SECONDS = 60;

// The error is a new one, since execFile's also holds the output, which can be
// a saved file's text, and a script's log would print it.
export const runGit: RunGit = (args) =>
  new Promise((resolve, reject) => {
    execFile(
      "git",
      [...args],
      {
        encoding: "utf8",
        env: gitEnv(),
        maxBuffer: 64 * 1024 * 1024,
        timeout: TIMEOUT_SECONDS * 1000,
      },
      (error, stdout, stderr) => {
        if (error === null) return resolve(stdout);
        const said = error.killed
          ? `git gave no answer in ${TIMEOUT_SECONDS} seconds`
          : oneLine(stderr) || `git failed (${error.code ?? "no exit code"})`;
        reject(new Error(said));
      }
    );
  });

// Without GIT_*, which a commit hook sets to point git at its own repository,
// and never waiting at a prompt for a password.
function gitEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (name.startsWith("GIT_")) delete env[name];
  }
  return { ...env, GIT_TERMINAL_PROMPT: "0" };
}

/**
 * Reads files saved on `repo`'s `transcripts` branch: a file's text, or null
 * when the branch has none of that name. Clones the branch at the first file
 * asked for, and logs the commit. Throws, at every file, when the branch can't
 * be fetched or any of its files can't be read.
 */
export function transcriptsBranch(
  { repo, log }: { repo: string; log: (line: string) => void },
  git: RunGit = runGit
): SavedFile {
  let read: Promise<ReadonlyMap<string, string>> | undefined;
  return async (fileName) => {
    read ??= readBranch(repo, log, git);
    return (await read).get(fileName) ?? null;
  };
}

async function readBranch(
  repo: string,
  log: (line: string) => void,
  git: RunGit
): Promise<ReadonlyMap<string, string>> {
  const folder = await mkdtemp(join(tmpdir(), "jesters-transcripts-"));
  try {
    const clone = join(folder, "clone");
    await orSay(
      `The ${BRANCH} branch can't be fetched`,
      git([
        "clone",
        "--quiet",
        "--bare",
        "--depth=1",
        "--single-branch",
        "--no-tags",
        `--branch=${BRANCH}`,
        repo,
        clone,
      ])
    );
    const inClone = (...args: string[]) => git([`--git-dir=${clone}`, ...args]);
    const unreadable = `The ${BRANCH} branch's copy can't be read`;
    const commit = (
      await orSay(unreadable, inClone("rev-parse", "HEAD"))
    ).trim();
    const listing = await orSay(unreadable, inClone("ls-tree", "-z", commit));
    const files = new Map<string, string>();
    // As git stored them, so no checkout setting changes a line end.
    for (const entry of listing.split("\0")) {
      const [, id, fileName] = /^\d+ blob (\w+)\t([^]+)$/.exec(entry) ?? [];
      if (id === undefined || fileName === undefined) continue;
      const text = await orSay(
        `The ${BRANCH} branch's ${fileName} can't be read at ${commit}`,
        inClone("cat-file", "blob", id)
      );
      files.set(fileName, text);
    }
    log(`Reading saved files from the ${BRANCH} branch at ${commit}`);
    return files;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function orSay(problem: string, output: Promise<string>) {
  try {
    return await output;
  } catch (error: unknown) {
    throw new Error(`${problem}: ${errorMessage(error)}`);
  }
}
