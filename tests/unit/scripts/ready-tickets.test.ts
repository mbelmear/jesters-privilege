/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { scriptsDir } from "../../paths";

const script = join(scriptsDir, "ready-tickets.sh");

// A stand-in for gh on the PATH, answering only the two requests the script
// should make, with the JSON each is given.
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ready-tickets-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

// Made up, in the shape gh 2.103.3 gives these fields.
const ticket = (number: number, title: string, more = {}) => ({
  number,
  title,
  assignees: [],
  blockedBy: { nodes: [], totalCount: 0 },
  subIssuesSummary: { total: 0, completed: 0, percentCompleted: 0 },
  ...more,
});

// Titles as GitHub has them (gh pr list --state merged, 2026-12-25).
const merged = [
  {
    number: 311,
    title:
      "Retro of #308: pr-status fails a head with no PR gate status, throwaway repos share a helper",
  },
  {
    number: 309,
    title:
      "Make the main-checkout guards and session checks work in Codex (#308)",
  },
  {
    number: 396,
    title:
      "Update domutils, sanitize-html, postcss-selector-parser, semver and parse5 past their advisories (#378, #389)",
  },
];

// Made up: a retro named in brackets, and a revert, neither of which builds
// #30.
const notBuilds = [
  { number: 40, title: "Standards: name the source (#30 retro)" },
  { number: 41, title: 'Revert "Add the menu (#30)"' },
];

// `prExit` is a made-up failure of the second request.
function ready(issues: object[], prs: object[] = [], prExit = 0) {
  writeFileSync(join(root, "issue"), JSON.stringify(issues));
  writeFileSync(join(root, "pr"), JSON.stringify(prs));
  writeFileSync(
    join(root, "gh"),
    `#!/bin/sh
case "$*" in
  "issue list --state open --label ready-for-agent --limit 200 --json number,title,assignees,blockedBy,subIssuesSummary")
    cat "${root}/issue" ;;
  "pr list --state merged --limit 1000 --json number,title")
    [ ${prExit} -eq 0 ] || exit ${prExit}
    cat "${root}/pr" ;;
  *) echo "unexpected: gh $*" >&2; exit 64 ;;
esac
`
  );
  chmodSync(join(root, "gh"), 0o755);
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${root}${delimiter}${process.env.PATH}` },
  });
}

describe("ready-tickets", () => {
  it("lists unblocked tickets by number, with who claimed each", () => {
    const { status, stdout } = ready([
      ticket(12, "Later", { assignees: [{ login: "mbelmear" }] }),
      ticket(7, "Sooner", { blockedBy: { nodes: [{ state: "CLOSED" }] } }),
      ticket(8, "Blocked", { blockedBy: { nodes: [{ state: "OPEN" }] } }),
      ticket(9, "A spec", { subIssuesSummary: { total: 3 } }),
    ]);

    expect(status).toBe(0);
    expect(stdout).toBe("#7  Sooner\n#12  Later  (claimed: mbelmear)\n");
  });

  it("names the merged PRs that built a ticket, but not its retro's", () => {
    const { stdout } = ready([ticket(308, "Codex guards")], merged);

    expect(stdout).toBe("#308  Codex guards  (merged: #309)\n");
  });

  it("reads each ticket a title names, and no longer number", () => {
    const { stdout } = ready(
      [ticket(37, "No"), ticket(378, "One"), ticket(389, "Two")],
      merged
    );

    expect(stdout).toBe(
      "#37  No\n#378  One  (merged: #396)\n#389  Two  (merged: #396)\n"
    );
  });

  it("doesn't count a retro named in brackets, or a revert", () => {
    const { stdout } = ready([ticket(30, "The menu")], notBuilds);

    expect(stdout).toBe("#30  The menu\n");
  });

  it("fails when the merged PRs can't be read, rather than list without them", () => {
    const { status, stdout } = ready([ticket(308, "Codex guards")], [], 1);

    expect(status).not.toBe(0);
    expect(stdout).toBe("");
  });
});
