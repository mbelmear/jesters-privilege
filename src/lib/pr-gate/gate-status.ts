// Whether the `PR gate` status is on a PR's head. The checks GitHub lists are
// only those that started, so a gate that never ran is missing from them, not
// failed: GitHub refused to start #309's, and pr-status passed a PR GitHub
// wouldn't merge. A failed status set before the latest review is stale too:
// #327's pr-status read the one from when it opened, while the run the review
// started was still queued. So is one replaced between two reads of it.
import {
  GATE_STATUS,
  type Check,
  type GateRun,
  type GateStatusNow,
  type GitHub,
} from "./github";
import { lastReviewedAt } from "./review";
import { finishedChecks, short, type Reader } from "./snapshot";
import { poll, WAITS } from "./waits";

export const hasGateStatus = (checks: readonly Check[]) =>
  checks.some((check) => check.name === GATE_STATUS);

/**
 * How the `PR gate` status stands against the newest passed review that counts.
 */
export type GateAge = "current" | "stale" | { unreadable: string };

/**
 * "stale" when the `PR gate` status among the checks failed before the newest
 * passed review that counts was posted: the review's comment started a gate
 * run, whose status is still to come. "stale" too when another status replaced
 * it since the checks were read, whose time says nothing of this one: #388 was
 * refused for lacking a review it had. A pass stands, as a later
 * review can't take it back. Unreadable, with the read's error, when GitHub
 * couldn't say.
 */
export function gateAge(
  pr: number,
  head: string,
  checks: readonly Check[],
  github: GitHub
): GateAge {
  const gate = checks.find((check) => check.name === GATE_STATUS);
  if (gate?.state !== "fail") return "current";
  let reviewedAt: string | undefined;
  let now: GateStatusNow | undefined;
  try {
    reviewedAt = lastReviewedAt(github.comments(pr));
    now = github.gateStatusNow(head);
  } catch (error) {
    return {
      unreadable: error instanceof Error ? error.message : String(error),
    };
  }
  if (!now) return "current";
  const replaced =
    now.state !== "failure" || now.description !== (gate.description ?? "");
  if (replaced) return "stale";
  if (!reviewedAt) return "current";
  return Date.parse(now.setAt) < Date.parse(reviewedAt) ? "stale" : "current";
}

// How long the wait for a status lasts, from its first read to its last.
const GATE_WAIT = `${((WAITS.gateStatus.tries - 1) * WAITS.gateStatus.seconds) / 60} minutes`;

/**
 * What to say when, after the wait, the status is stale or its age can't be
 * read.
 */
export function staleGateReport(age: GateAge): string[] {
  if (age === "current") return [];
  if (age === "stale") {
    return [
      `${GATE_STATUS}'s status predates the latest passed review, or was replaced as it was read, and none newer came in ${GATE_WAIT}; once the gate's run ends, run this again.`,
    ];
  }
  return [
    `Couldn't read whether ${GATE_STATUS}'s status predates the latest passed review: ${age.unreadable}`,
  ];
}

/**
 * The finished checks, read again until the status is among them and current:
 * a review just recorded or a push sets it in about a minute. As last read,
 * with its age, if it never comes.
 */
export async function waitForGate(
  pr: number,
  head: string,
  finished: Check[],
  reader: Reader
): Promise<{ checks: Check[]; age: GateAge }> {
  let checks = finished;
  let age: GateAge = "current";
  let first = true;
  await poll(WAITS.gateStatus, reader.clock, async () => {
    // The first try takes the checks already read; each after reads them again.
    const read = first ? finished : await finishedChecks(pr, head, reader);
    first = false;
    // None if the connection dropped, or GitHub listed none: keep those read
    // before.
    if (read.length) checks = read;
    if (!hasGateStatus(checks)) return undefined;
    age = gateAge(pr, head, checks, reader.github);
    return age === "current" || undefined;
  });
  return { checks, age };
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
