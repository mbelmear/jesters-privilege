/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot, scriptsDir } from "../../paths";

const HIDDEN =
  'import("./scripts/typed-input.ts").then(async (m) => console.log("got", (await m.askHidden("Key")).length + " letters"))';
const IN_A_TERMINAL = `
import os, pty, sys
pid, fd = pty.fork()
if pid == 0:
    os.execv(sys.argv[1], [sys.argv[1], "-e", sys.argv[2]])
shown, typed = b"", False
while True:
    try:
        read = os.read(fd, 4096)
    except OSError:
        break
    if not read:
        break
    shown += read
    if not typed and b"(hidden): " in shown:
        os.write(fd, b"made-up-key\\r")
        typed = True
os.waitpid(pid, 0)
print(shown.decode())
`;

// Claude Code's `!` prefix gives a script no keyboard. #159's wizard and
// #368's eval each read that as an answer. ESLint holds the TypeScript scripts
// to scripts/typed-input.ts.
describe("a script that asks for typed input", () => {
  const asking = readdirSync(scriptsDir)
    .filter((name) => name.endsWith(".sh"))
    .map((name) => ({
      name,
      text: readFileSync(join(scriptsDir, name), "utf8"),
    }))
    // Bash's hidden and edited reads, and the wizards' yes-or-no.
    .filter(({ text }) => /\bread -(?:rs|e)\b|^confirm\(\)/m.test(text));

  it("is found by this test", () => {
    expect(asking.map(({ name }) => name)).toContain("anthropic-key-wizard.sh");
  });

  it.each(asking)("$name checks for a keyboard", ({ text }) => {
    expect(text).toContain("[[ ! -t 0 ]]");
  });

  it("is refused by typed-input.ts with no keyboard, rather than answered no", () => {
    const { status, stderr } = spawnSync(
      join(repoRoot, "node_modules/.bin/tsx"),
      ["-e", 'import("./scripts/typed-input.ts").then((m) => m.askYes("Go?"))'],
      { cwd: repoRoot, encoding: "utf8", input: "yes\n" }
    );
    expect(status).not.toBe(0);
    expect(stderr).toContain("Run this in your own terminal");
  });

  // Python opens the terminal, which Node can't. Typed the moment the question
  // shows: printed too early, it let the terminal echo the key.
  it("never shows a hidden answer", () => {
    const { stdout } = spawnSync(
      "python3",
      ["-c", IN_A_TERMINAL, join(repoRoot, "node_modules/.bin/tsx"), HIDDEN],
      { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }
    );
    expect(stdout).toContain("got 11 letters");
    expect(stdout).not.toContain("made-up-key");
  }, 30_000);
});
