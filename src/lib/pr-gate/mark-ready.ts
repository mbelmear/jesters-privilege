// npm run mark-ready: hand a visual PR to a Jester by adding the
// `ready-for-human` label. Beyond that it only comments, to carry a review over
// a clean merge of main or a version bump (review.ts). A Jester judges the
// preview, not the code, so first it refuses what a merge refuses: a head
// without a passed review, a PR that would close an issue it doesn't name, a
// first-screen change without its cost. These come before the wait, so they
// fail in seconds, not minutes. Then it waits as pr-status does, and labels
// only when every check passes, the previews are built from the head, and the
// PR merges cleanly with main, so a Jester never reviews a preview that can't
// merge. A push during that wait is refused, as its head was never checked.
// Last, it names each content file the PR leaves with more draft marks, whose
// wording the Jester is asked to approve (added-drafts.ts).
import { addedDrafts, draftsLine } from "./added-drafts";
import { requireNamedClosures } from "./closing-issues";
import { requireFirstScreenCost, type FirstScreen } from "./first-screen-cost";
import {
  isOpenElseSay,
  waitForHead,
  type Gate,
  type HeadStatus,
} from "./pr-status";
import type { PullRequest } from "./github";
import { requireReview } from "./review";
import {
  builtUrls,
  pushedHead,
  Refusal,
  refusalExit,
  refusing,
  type Action,
} from "./snapshot";

export type MarkReadyGate = Gate & { firstScreen: FirstScreen };

const ACTION: Action = "label";

/** Returns the exit code: 0 once labelled. */
export async function markReady(
  pr: number,
  gate: MarkReadyGate
): Promise<number> {
  try {
    await label(pr, gate);
    return 0;
  } catch (error) {
    return refusalExit(error, gate.err);
  }
}

async function label(pr: number, gate: MarkReadyGate) {
  const { github } = gate;
  let pullRequest: PullRequest;
  let head: string;
  try {
    pullRequest = github.pullRequest(pr);
    head = await pushedHead(pr, pullRequest, gate);
  } catch (error) {
    // The read's or the wait's own message first, so this one's "above" points
    // at it.
    sayError(error, gate.err);
    throw refusing(
      ACTION,
      pr,
      "GitHub doesn't show this checkout's commit (see above)."
    );
  }

  requireReview(pr, head, ACTION, gate);
  const contents = github.contents(pr);
  requireNamedClosures(pr, contents, ACTION);
  requireFirstScreenCost(pr, contents, gate.firstScreen, ACTION);

  const status = await waitForPr(pr, pullRequest, head, gate);
  if (status?.result !== "passed") {
    throw refusing(ACTION, pr, "pr-status didn't pass (see above).");
  }
  if (!builtUrls(status.preview)) {
    throw refusing(ACTION, pr, "no preview built from its head yet.");
  }
  if (github.pullRequest(pr).head !== head) {
    throw refusing(ACTION, pr, "its head moved after the wait; run it again.");
  }
  // Read before the label, so a failed read leaves the PR without one.
  const drafts = addedDrafts(gate.git, head, contents.files);
  github.addLabel(pr, "ready-for-human");
  if (drafts.length > 0) gate.err(draftsLine(drafts));
}

/**
 * pr-status's wait and report, on stderr, as when mark-ready kept
 * pr-status's output for its own checks. Undefined if it didn't finish: a
 * closed PR, or an error, said as pr-status says one on its way out.
 */
async function waitForPr(
  pr: number,
  pullRequest: PullRequest,
  head: string,
  gate: Gate
): Promise<HeadStatus | undefined> {
  const status = { ...gate, out: gate.err };
  if (!isOpenElseSay(pr, pullRequest, status.out)) return undefined;
  try {
    return await waitForHead(pr, head, status);
  } catch (error) {
    sayError(error, gate.err);
    return undefined;
  }
}

/**
 * Says an error as the shell steps said one before mark-ready refused: a
 * refusal whole, anything else by its first line, gh having printed the rest.
 */
function sayError(error: unknown, err: (line: string) => void) {
  const message = error instanceof Error ? error.message : String(error);
  const lines = message.split("\n");
  (error instanceof Refusal ? lines : lines.slice(0, 1)).forEach(err);
}
