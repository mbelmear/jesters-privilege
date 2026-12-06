/**
 * @jest-environment node
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scriptsDir } from "../../paths";

const script = join(scriptsDir, "block-main-checkout-edits.sh");

// Hooks inherit GIT_DIR and GIT_INDEX_FILE (freshen-main-checkout.test.ts).
const env = { ...process.env };
for (const name of Object.keys(env)) {
  if (name.startsWith("GIT_")) delete env[name];
}

describe("block-main-checkout-edits", () => {
  let root: string;
  let main: string;
  let worktree: string;
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();

  // The hook runs outside both checkouts, so a relative path can only resolve
  // from the input's cwd.
  const hook = (input: object) =>
    spawnSync("bash", [script], {
      cwd: root,
      env,
      encoding: "utf8",
      input: JSON.stringify(input),
    });
  // Codex's input for an edit, as its hooks page gives it
  // (https://developers.openai.com/codex/hooks, PreToolUse, read 2026-12-06).
  const patch = (cwd: string, ...lines: string[]) =>
    hook({
      cwd,
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: {
        command: ["*** Begin Patch", ...lines, "*** End Patch", ""].join("\n"),
      },
    });

  const expectRefused = (result: ReturnType<typeof hook>, file: string) => {
    expect(result.stderr).toContain(`Refusing to edit ${file}:`);
    expect(result.stderr).toContain("the main checkout belongs to the human");
    expect(result.stderr).toContain("npm run worktree");
    expect(result.status).toBe(2);
  };
  const expectAllowed = (result: ReturnType<typeof hook>) => {
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  };

  beforeAll(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "block-main-edits-")));
    main = join(root, "main");
    worktree = join(root, "jp-1");
    git(root, "init", "--quiet", "--initial-branch=main", main);
    mkdirSync(join(main, "docs"));
    writeFileSync(join(main, "docs/file"), "first\n");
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

  describe("Claude Code's input", () => {
    it.each([
      ["Edit", "file_path"],
      ["Write", "file_path"],
      ["NotebookEdit", "notebook_path"],
    ])("guards %s by its %s", (tool_name, key) => {
      const edit = (file: string) =>
        hook({ cwd: main, tool_name, tool_input: { [key]: file } });

      expectRefused(edit(join(main, "docs/file")), join(main, "docs/file"));
      expectRefused(edit(join(main, "new/file")), join(main, "new/file"));
      expectAllowed(edit(join(worktree, "docs/file")));
      expectAllowed(edit(join(root, "notes")));
    });
  });

  describe("Codex's apply_patch", () => {
    // Each names one file in the checkout under test; the move's source is
    // outside any checkout, so only its destination can refuse it.
    const changes: [string, (file: string) => string[]][] = [
      ["adds", (file) => [`*** Add File: ${file}`, "+new"]],
      [
        "updates",
        (file) => [`*** Update File: ${file}`, "@@", "-first", "+second"],
      ],
      ["deletes", (file) => [`*** Delete File: ${file}`]],
      [
        "moves to",
        (file) => [
          `*** Update File: ${join(root, "notes")}`,
          `*** Move to: ${file}`,
          "@@",
          "-first",
          "+second",
        ],
      ],
    ];

    it.each(changes)(
      "is refused when it %s a file in the main checkout",
      (_, lines) => {
        const file = join(main, "docs/file");

        expectRefused(patch(main, ...lines("docs/file")), file);
        expectRefused(patch(worktree, ...lines(file)), file);
      }
    );

    it.each(changes)(
      "is allowed when it %s a file in a worktree",
      (_, lines) => {
        expectAllowed(patch(worktree, ...lines("docs/file")));
        expectAllowed(patch(main, ...lines(join(worktree, "docs/file"))));
      }
    );

    it("reads a relative path from a subdirectory, and one that climbs out", () => {
      const climbing = patch(worktree, "*** Delete File: ../main/docs/file");

      expectRefused(
        patch(join(main, "docs"), "*** Delete File: file"),
        join(main, "docs/file")
      );
      expect(climbing.stderr).toContain("Refusing to edit");
      expect(climbing.status).toBe(2);
    });

    it("is refused whole when only a later file is in the main checkout", () => {
      const file = join(main, "a file with spaces");

      expectRefused(
        patch(
          worktree,
          "*** Update File: docs/file",
          "@@",
          "-first",
          "+second",
          `*** Add File: ${file}`,
          "+new"
        ),
        file
      );
    });

    // Codex's parser trims the line before it looks for a header, except in an
    // update, where a leading space marks a line of the file (process_line in
    // openai/codex's codex-rs/apply-patch/src/streaming_parser.rs, read
    // 2026-12-06).
    it("finds a header with spaces around it", () => {
      expectRefused(
        patch(
          main,
          `*** Delete File: ${join(worktree, "docs/file")}`,
          "  *** Delete File: docs/file  "
        ),
        join(main, "docs/file")
      );
    });

    it("leaves alone a header that is only text in the file it edits", () => {
      expectAllowed(
        patch(
          main,
          `*** Update File: ${join(worktree, "docs/file")}`,
          "@@",
          " *** Delete File: docs/file",
          "-*** Add File: docs/file",
          "+*** Update File: docs/file",
          `*** Add File: ${join(worktree, "docs/new")}`,
          "+*** Delete File: docs/file"
        )
      );
    });
  });
});
