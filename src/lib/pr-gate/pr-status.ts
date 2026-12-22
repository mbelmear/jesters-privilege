// npm run pr-status: wait for a PR's head to finish CI and get its previews,
// then report every check, each browser test that passed only on a retry, the
// previews built from that head, and whether it merges cleanly with main. A
// push during the wait stops it. A head without the `PR gate` status fails,
// since main's ruleset requires it, after waiting for it, and for a newer one
// when a failed status predates the latest passed review or was replaced as it
// was read. A head that lacks only a passed review passes here, not in
// mark-ready. Read-only.
import { anyFailed, failedCheckReport, onlyUnreviewed } from "./failed-checks";
import {
  gateMissingReport,
  hasGateStatus,
  staleGateReport,
  waitForGate,
} from "./gate-status";
import type { MergesCleanly } from "./git";
import type { Check, CheckState, PullRequest } from "./github";
import { flakyTestReport } from "./flaky-checks";
import {
  finishedChecks,
  preview,
  pushedHead,
  refusalExit,
  type Preview,
  short,
  type Reader,
} from "./snapshot";

export type Gate = Reader & {
  out: (line: string) => void;
  err: (line: string) => void;
};

const MERGES: Record<MergesCleanly, string> = {
  yes: "yes",
  no: "no (CONFLICTING)",
  unknown: "unknown (couldn't fetch)",
};

// gh's own table puts what needs looking at first, then sorts by name; its
// JSON, which the gate reads, comes in no order.
const TABLE_ORDER: Record<CheckState, number> = {
  fail: 0,
  cancel: 1,
  pending: 2,
  pass: 3,
  skipping: 4,
};
const asGhTable = (a: Check, b: Check) =>
  TABLE_ORDER[a.state] - TABLE_ORDER[b.state] || byByte(a.name, b.name);

// As Go compares strings, which gh does: capitals sort before lower case.
const byByte = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Returns the exit code: 0 when every check passed, `PR gate` among them unless
 * it only waits for a passed review, and it merges cleanly.
 */
export async function prStatus(pr: number, gate: Gate): Promise<number> {
  try {
    return await report(pr, gate);
  } catch (error) {
    return refusalExit(error, gate.err);
  }
}

async function report(pr: number, gate: Gate): Promise<number> {
  const pullRequest = gate.github.pullRequest(pr);
  if (!isOpenElseSay(pr, pullRequest, gate.out)) return 1;
  const head = await pushedHead(pr, pullRequest, gate);
  const { result } = await waitForHead(pr, head, gate);
  if (result === "awaits review") {
    gate.out(
      "Every check that ran passed. The PR gate waits for a passed review, and checks its other rules once it has one."
    );
  }
  return result === "failed" ? 1 : 0;
}

/** Whether the PR is open; if not, says so, as there's nothing to wait for. */
export function isOpenElseSay(
  pr: number,
  { state }: PullRequest,
  say: (line: string) => void
): boolean {
  if (state === "OPEN") return true;
  say(`#${pr} is ${state}; nothing to wait for.`);
  return false;
}

/** Both addresses: what no live Episode has yet shows only in the second. */
function previewReport(built: Preview, head: string): string[] {
  if (built.skipped) return ["Preview: none, its job was skipped"];
  if (!built.urls) return [`Preview: none built from ${short(head)} yet`];
  return [
    `Preview, live feed: ${built.urls.live}`,
    `Preview, test Episodes: ${built.urls.fixture}`,
  ];
}

export type HeadStatus = {
  /** "awaits review" when a passed review is all it lacks. */
  result: "passed" | "awaits review" | "failed";
  preview?: Preview;
};

/**
 * Waits for `head`'s checks and preview, reporting each, then whether it
 * merges cleanly. Passed when every check passed, `PR gate` among them, and
 * it merges cleanly.
 */
export async function waitForHead(
  pr: number,
  head: string,
  gate: Gate
): Promise<HeadStatus> {
  const { github, git, out } = gate;
  out(`#${pr} at ${short(head)}`);

  // A PR that already conflicts would only be refused after the checks, so say
  // so now. Main can still move during the wait, so it's asked again at the
  // end.
  if (git.mergesCleanly(head) === "no") {
    out(
      "Merges cleanly with main: no (CONFLICTING); merge origin/main in and push first."
    );
    return { result: "failed" };
  }

  const finished = await finishedChecks(pr, head, gate);
  if (!finished.length) {
    gate.err(
      `No checks reported on #${pr} yet; wait for CI to start, then run this again.`
    );
    return { result: "failed" };
  }
  const { checks, age } = await waitForGate(pr, head, finished, gate);
  const gateSet = hasGateStatus(checks);
  const passed = gateSet && !anyFailed(checks);
  if (!gateSet) gate.err(gateMissingReport(pr, head, github));
  failedCheckReport(checks, github).forEach(gate.err);
  staleGateReport(age).forEach(gate.err);
  for (const check of [...checks].sort(asGhTable)) {
    out(`${check.name}\t${check.state}`);
  }
  flakyTestReport(checks, github).forEach(out);

  const built = await preview(pr, head, checks, gate);
  previewReport(built, head).forEach(out);

  const merges = git.mergesCleanly(head);
  out(`Merges cleanly with main: ${MERGES[merges]}`);
  const result = (): HeadStatus["result"] => {
    if (merges !== "yes") return "failed";
    if (passed) return "passed";
    // A stale status was set before the review, or has been replaced since, so
    // it can't say one is missing.
    return age === "current" && onlyUnreviewed(checks)
      ? "awaits review"
      : "failed";
  };
  return { result: result(), preview: built };
}
