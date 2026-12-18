// Why a PR's checks failed, printed once every check has finished. A failed
// job's link says only that it failed; its log says why (#193 took five calls
// to find a missing library without it). Whether main's head fails the same
// check says whose failure it likely is: if main does too, CI itself is likely
// broken rather than the PR (#200; #196's runner image failed every PR at
// once).
import { GATE_JOB, GATE_STATUS, type Check, type GitHub } from "./github";
import { jobLines } from "./job-log";
import { UNREVIEWED } from "./review";

/**
 * Whether the checks failed: any failed, or was cancelled, which gh alone
 * counts as passing, unless a newer gate run superseded it.
 */
export const anyFailed = (checks: readonly Check[]) =>
  checks.some((check) => check.state === "fail" || needsRerun(check, checks));

/**
 * Whether the only thing the checks lack is a passed review: the `PR gate`
 * status refused the head for that, nothing else failed, and a check besides
 * the gate's own passed, so CI did start. Every head is like this between its
 * push and its review (#380's pr-status failed three).
 */
export const onlyUnreviewed = (checks: readonly Check[]) =>
  checks.some(unreviewed) &&
  checks.some((check) => check.state === "pass" && check.name !== GATE_JOB) &&
  checks.every(
    (check) =>
      unreviewed(check) ||
      (check.state !== "fail" && !needsRerun(check, checks))
  );

const unreviewed = (check: Check) =>
  check.name === GATE_STATUS &&
  check.state === "fail" &&
  !!check.description?.includes(UNREVIEWED);

const needsRerun = (check: Check, checks: readonly Check[]) =>
  check.state === "cancel" && !superseded(check, checks);

// The gate workflow cancels a run when a newer one starts for the same PR, as
// a review-passed comment soon after the PR opens does (#330), or a comment
// edited soon after a push (#380). Once the status passed, or says the head
// has no passed review, the cancelled job needs no rerun.
const superseded = (check: Check, checks: readonly Check[]) =>
  check.name === GATE_JOB &&
  checks.some(
    (other) =>
      (other.name === GATE_STATUS && other.state === "pass") ||
      unreviewed(other)
  );

/** The report's lines, for stderr. */
export function failedCheckReport(
  checks: readonly Check[],
  github: GitHub
): string[] {
  const cancelled = checks.filter((check) => needsRerun(check, checks));
  const fails = checks.filter((check) => check.state === "fail");
  return [
    ...cancelled.map(
      (check) =>
        `${check.name} was cancelled. Rerun it from its run: ${check.link}`
    ),
    ...fails.flatMap((check) => jobErrors(check, github)),
    ...fails.map((check) => `${check.name}: ${whose(check, github)}`),
  ];
}

// Main is never a PR, so how main ran the gate says nothing; its status's
// line says why it refused.
const whose = (check: Check, github: GitHub) =>
  check.name === GATE_STATUS
    ? check.description || `it set no reason: ${check.link}`
    : onMain(check.name, github);

/** The job's log from its first error on. */
function jobErrors(check: Check, github: GitHub): string[] {
  const { name, link } = check;
  const lines = jobLines(check, github);
  if (lines === "no job") return [];
  if (lines === "unreadable") return [`Couldn't read ${name}'s log: ${link}`];
  const first = lines.findIndex((line) => line.includes("##[error]"));
  if (first === -1) {
    return [`${name} failed, with no ##[error] line in its log: ${link}`];
  }
  const errors = lines.slice(first, first + 20);
  // A log ends in a newline, which isn't a line of its own.
  while (errors.at(-1) === "") errors.pop();
  return [`${name} failed:`, ...errors];
}

function onMain(name: string, github: GitHub): string {
  let main: string;
  try {
    main = github.mainCheck(name);
  } catch {
    return "couldn't read main's run of it.";
  }
  // An empty answer says nothing about main's run either.
  if (!main) return "couldn't read main's run of it.";
  switch (main) {
    case "failure":
      return "main's head fails it too, so the cause is likely CI, not this PR.";
    case "success":
      return "main's head passes it.";
    case "pending":
      return "main's head is still running it.";
    case "none":
      return "main's head hasn't run it.";
    default:
      return `main's head ended it as ${main}.`;
  }
}
