/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { scriptsDir } from "../../paths";

const script = join(scriptsDir, "ready-tickets.sh");

// A stand-in for gh on the PATH, answering `gh issue list` and `gh pr list`
// with the JSON each is given, and applying a --jq filter as gh does.
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ready-tickets-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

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

function ready(issues: object[], prs: object[] = [], prExit = 0) {
  writeFileSync(join(root, "issue"), JSON.stringify(issues));
  writeFileSync(join(root, "pr"), JSON.stringify(prs));
  writeFileSync(
    join(root, "gh"),
    `#!/bin/sh
[ "$1" = pr ] && [ ${prExit} -ne 0 ] && exit ${prExit}
file="${root}/$1"
while [ $# -gt 0 ] && [ "$1" != --jq ]; do shift; done
if [ $# -gt 0 ]; then jq -r "$2" "$file"; else cat "$file"; fi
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

  it("fails when the merged PRs can't be read, rather than list without them", () => {
    const { status, stdout } = ready([ticket(308, "Codex guards")], [], 1);

    expect(status).not.toBe(0);
    expect(stdout).toBe("");
  });
});
