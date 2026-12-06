/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import {
  accessSync,
  constants,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoRoot, scriptsDir } from "../paths";

// Claude Code and Codex run the same hooks, each from its own file. Codex's
// copy once had an edit guard that passed every edit, no git guard, and one
// of the four session-start checks (#308).
type Hook = { type: string; command: string; timeout?: number };
type Config = {
  hooks: Record<string, { matcher?: string; hooks: Hook[] }[]>;
};
const read = (file: string) =>
  JSON.parse(readFileSync(join(repoRoot, file), "utf8")) as Config;

const claude = read(".claude/settings.json");
const codex = read(".codex/hooks.json");

const scriptOf = ({ command }: Hook) =>
  /\/scripts\/([\w-]+\.sh)$/.exec(command)?.[1] ?? command;

// What runs for an event, on one tool when it's a tool's event.
const running = (config: Config, event: string, tool = "") =>
  (config.hooks[event] ?? [])
    .filter(({ matcher }) => new RegExp(`^(?:${matcher ?? ".*"})$`).test(tool))
    .flatMap(({ hooks }) => hooks)
    .map((hook) => ({ script: scriptOf(hook), timeout: hook.timeout }));

const everyHook = (config: Config) =>
  Object.values(config.hooks).flatMap((groups) =>
    groups.flatMap(({ hooks }) => hooks)
  );

describe("agent hooks", () => {
  it("run the same scripts for each event in Claude Code and Codex", () => {
    const scripts = (config: Config) =>
      Object.fromEntries(
        Object.entries(config.hooks).map(([event, groups]) => [
          event,
          groups.flatMap(({ hooks }) => hooks.map(scriptOf)).sort(),
        ])
      );

    expect(scripts(codex)).toEqual(scripts(claude));
  });

  it("open a session with the same checks and timeouts", () => {
    expect(running(claude, "SessionStart")).not.toEqual([]);
    expect(running(codex, "SessionStart")).toEqual(
      running(claude, "SessionStart")
    );
  });

  // Codex edits files with apply_patch, where Claude Code has three tools.
  it.each([
    ["Edit", "apply_patch", "block-main-checkout-edits.sh"],
    ["Write", "apply_patch", "block-main-checkout-edits.sh"],
    ["NotebookEdit", "apply_patch", "block-main-checkout-edits.sh"],
    ["Bash", "Bash", "block-main-checkout-git.sh"],
  ])(
    "guard Claude Code's %s and Codex's %s with %s",
    (claudeTool, codexTool, script) => {
      const guard = [{ script, timeout: undefined }];

      expect(running(claude, "PreToolUse", claudeTool)).toEqual(guard);
      expect(running(codex, "PreToolUse", codexTool)).toEqual(guard);
    }
  );

  it("name scripts that exist and can run", () => {
    for (const hook of [...everyHook(claude), ...everyHook(codex)]) {
      expect(() =>
        accessSync(join(scriptsDir, scriptOf(hook)), constants.X_OK)
      ).not.toThrow();
    }
  });

  // Codex runs a hook from the session's working directory and doesn't set
  // CLAUDE_PROJECT_DIR.
  describe("Codex's commands", () => {
    let root: string;
    let main: string;
    let worktree: string;
    const env = { ...process.env };
    // Hooks inherit GIT_DIR and GIT_INDEX_FILE (freshen-main-checkout.test.ts).
    for (const name of Object.keys(env)) {
      if (name.startsWith("GIT_") || name === "CLAUDE_PROJECT_DIR")
        delete env[name];
    }
    const git = (cwd: string, ...args: string[]) =>
      execFileSync("git", args, { cwd, env });

    // Each script is a stand-in that prints the path it was run by, in a
    // repository whose own path has a space.
    beforeAll(() => {
      root = realpathSync(mkdtempSync(join(tmpdir(), "agent hooks-")));
      main = join(root, "main");
      worktree = join(root, "jp-1");
      git(root, "init", "--quiet", "--initial-branch=main", main);
      mkdirSync(join(main, "scripts"));
      mkdirSync(join(main, "docs"));
      writeFileSync(join(main, "docs/file"), "first\n");
      for (const hook of everyHook(codex)) {
        writeFileSync(
          join(main, "scripts", scriptOf(hook)),
          '#!/bin/sh\nprintf %s "$0"\n',
          { mode: 0o755 }
        );
      }
      git(main, "add", "-A");
      git(
        main,
        "-c",
        "user.email=test@example.com",
        "-c",
        "user.name=Test",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "--quiet",
        "-m",
        "first"
      );
      git(main, "worktree", "add", "--quiet", "-b", "ticket", worktree);
    });

    afterAll(() => {
      rmSync(root, { recursive: true, force: true });
    });

    it.each(everyHook(codex).map((hook) => [scriptOf(hook), hook.command]))(
      "find %s from the main checkout, a worktree and a subdirectory",
      (script, command) => {
        const run = (cwd: string) =>
          execFileSync("sh", ["-c", command], { cwd, env, encoding: "utf8" });

        for (const checkout of [main, worktree]) {
          const path = join(checkout, "scripts", script);
          expect(run(checkout)).toBe(path);
          expect(run(join(checkout, "docs"))).toBe(path);
        }
      }
    );
  });
});
