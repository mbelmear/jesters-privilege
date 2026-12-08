// Whether the `PR gate` status is on a PR's head. The checks GitHub lists are
// only those that started, so a gate that never ran is missing from them, not
// failed: GitHub refused to start #309's, and pr-status passed a PR GitHub
// wouldn't merge.
import { GATE_STATUS, type Check, type GateRun, type GitHub } from "./github";
import { finishedChecks, short, type Reader } from "./snapshot";
import { poll, WAITS } from "./waits";

export const hasGateStatus = (checks: readonly Check[]) =>
  checks.some((check) => check.name === GATE_STATUS);

/**
 * The finished checks, read again until the status is among them: a review
 * just recorded or a push sets it in about a minute. As last read if it never
 * comes.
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
    return hasGateStatus(checks) || undefined;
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
