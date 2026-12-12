// Whether the `PR gate` status is on a PR's head. The checks GitHub lists are
// only those that started, so a gate that never ran is missing from them, not
// failed: GitHub refused to start #309's, and pr-status passed a PR GitHub
// wouldn't merge. A failed status set before the latest review is stale too:
// #327's pr-status read the one from when it opened, while the run the review
// started was still queued.
import { GATE_STATUS, type Check, type GateRun, type GitHub } from "./github";
import { lastReviewedAt } from "./review";
import { finishedChecks, short, type Reader } from "./snapshot";
import { poll, WAITS } from "./waits";

export const hasGateStatus = (checks: readonly Check[]) =>
  checks.some((check) => check.name === GATE_STATUS);

/**
 * Whether the `PR gate` status among the checks failed before the newest
 * passed review that counts was posted: that review's comment started a gate
 * run, whose status is still to come. A pass stands, as a later review can't
 * take it back. "unreadable" if GitHub couldn't say.
 */
export function staleGate(
  pr: number,
  head: string,
  checks: readonly Check[],
  github: GitHub
): boolean | "unreadable" {
  const gate = checks.find((check) => check.name === GATE_STATUS);
  if (!gate || gate.state === "pass") return false;
  let reviewedAt: string | undefined;
  let setAt: string | undefined;
  try {
    reviewedAt = lastReviewedAt(github.comments(pr));
    setAt = github.gateStatusSetAt(head);
  } catch {
    return "unreadable";
  }
  if (!reviewedAt || !setAt) return false;
  return Date.parse(setAt) < Date.parse(reviewedAt);
}

/** What to say when the status is stale or can't be told apart after the wait. */
export function staleGateReport(stale: boolean | "unreadable"): string[] {
  if (stale === "unreadable") {
    return [
      `Couldn't read whether ${GATE_STATUS}'s status predates the latest passed review.`,
    ];
  }
  return stale
    ? [
        `${GATE_STATUS}'s status predates the latest passed review, and none newer came in two minutes; once the gate's run for that review ends, run this again.`,
      ]
    : [];
}

/**
 * The finished checks, read again until the status is among them and isn't
 * stale: a review just recorded or a push sets it in about a minute. As last
 * read if it never comes.
 */
export async function waitForGate(
  pr: number,
  head: string,
  finished: Check[],
  reader: Reader
): Promise<Check[]> {
  let checks = finished;
  let first = true;
  await poll(WAITS.gateStatus, reader.clock, async () => {
    // The first try takes the checks already read; each after reads them again.
    const read = first ? finished : await finishedChecks(pr, head, reader);
    first = false;
    // None if the connection dropped, or GitHub listed none: keep those read before.
    if (read.length) checks = read;
    if (!hasGateStatus(checks)) return undefined;
    return staleGate(pr, head, checks, reader.github) === false || undefined;
  });
  return checks;
}

/** Why the status is missing, as far as the workflow's runs say. */
export function gateMissingReport(
  pr: number,
  head: string,
  github: GitHub
): string {
  return `${GATE_STATUS} has set no status on ${short(head)}, so GitHub won't merge #${pr}. ${newestRun(head, github)}`;
}

function newestRun(head: string, github: GitHub): string {
  let run: GateRun | undefined;
  try {
    run = github.gateRun(head);
  } catch {
    return "Couldn't read its runs.";
  }
  if (!run) return "No change to the PR started a run of it on this head.";
  // gh run view only guesses at the cause of one that never started.
  return run.state === "startup_failure"
    ? `Its newest run on this head (${run.state}) never started; its page says why, under Annotations: ${run.link}`
    : `Its newest run on this head (${run.state}): ${run.link}`;
}
