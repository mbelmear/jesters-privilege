// What the gate reads of a PR, each read or decided here once: its head, its
// checks, and the previews built from that head. Why a failed check failed is
// failed-checks.ts; whether it merges cleanly, git.ts.
import type { Git } from "./git";
import {
  Disconnected,
  type Check,
  type GitHub,
  type PullRequest,
} from "./github";
import { poll, WAITS, type Clock } from "./waits";

export type Reader = { github: GitHub; git: Git; clock: Clock };

/** A command stops here; its message says why and what to do. */
export class Refusal extends Error {}

/** What a command refuses to do, as its refusals say it. */
export type Action = "merge" | "label";

/** "Refusing to <action> #<pr>: <why>", then any lines on what to do. */
export const refusing = (
  action: Action,
  pr: number,
  why: string,
  ...next: string[]
) => new Refusal([`Refusing to ${action} #${pr}: ${why}`, ...next].join("\n"));

/**
 * A command's exit code for a refusal, having said it line by line; anything
 * else is rethrown.
 */
export function refusalExit(error: unknown, err: (line: string) => void) {
  if (!(error instanceof Refusal)) throw error;
  error.message.split("\n").forEach(err);
  return 1;
}

/**
 * The PR's head. Run from a checkout of the PR's branch, it first waits for
 * GitHub to show the commit checked out here, so a run straight after `git
 * push` reads that commit, not the one before it (#57).
 */
export async function pushedHead(
  pr: number,
  pullRequest: PullRequest,
  { github, git, clock }: Reader
) {
  const { branch } = pullRequest;
  // Outside the branch's checkout there's no local head to wait for.
  const local = git.branch() === branch ? git.head() : undefined;
  // The first try takes the head already read; each after reads it again.
  let head: string | undefined;
  const shown = await poll(WAITS.pushedHead, clock, () => {
    head = head === undefined ? pullRequest.head : github.pullRequest(pr).head;
    return local === undefined || head === local ? head : undefined;
  });
  if (shown === undefined) {
    throw new Refusal(
      `#${pr} is at ${short(head ?? "")} on GitHub, but ${branch} here is at ${short(local ?? "")}; push or pull until they match.`
    );
  }
  return shown;
}

/**
 * Refuses once the PR's head is no longer `head`. Throws the read's own error
 * if it can't tell.
 */
function refuseMoved(pr: number, head: string, github: GitHub) {
  const now = github.head(pr);
  if (now === head) return;
  throw new Refusal(
    `#${pr} moved from ${short(head)} to ${short(now)} during the wait; run this again.`
  );
}

/**
 * The checks on `head`. gh reads those of whatever head the PR has now, so the
 * head is read after them, and a push since refuses: #323's report gave one
 * commit another's checks. A dropped connection reads as undefined, so a poll
 * asks again.
 */
function readChecks(
  pr: number,
  head: string,
  github: GitHub
): Check[] | undefined {
  try {
    const checks = github.checks(pr);
    refuseMoved(pr, head, github);
    return checks;
  } catch (error) {
    if (error instanceof Disconnected) return undefined;
    throw error;
  }
}

/**
 * The checks on `head`, the PR's, once they've appeared and none is pending;
 * none if none appeared. gh alone stops at the first failure while others run,
 * so this waits for every one.
 */
export async function finishedChecks(
  pr: number,
  head: string,
  { github, clock }: Reader
): Promise<Check[]> {
  const appeared = await poll(WAITS.checksAppear, clock, () => {
    const checks = readChecks(pr, head, github);
    return checks?.length ? checks : undefined;
  });
  if (appeared === undefined) return [];
  const finished = await poll(WAITS.pendingChecks, clock, async () => {
    const checks = await poll(WAITS.disconnected, clock, () =>
      readChecks(pr, head, github)
    );
    if (checks === undefined) {
      throw new Refusal(
        `Couldn't reach GitHub to read #${pr}'s checks after ${WAITS.disconnected.tries} tries. Run this again once it's back.`
      );
    }
    return checks.some((check) => check.state === "pending")
      ? undefined
      : checks;
  });
  return finished ?? [];
}

export const PREVIEW_JOB = "Preview URL";

/** The live feed's preview, and the one with the fixture's test Episodes. */
export type Preview =
  | { skipped: true }
  | { skipped: false; urls?: { live: string; fixture: string } };

/**
 * The previews built from `head`, from the comment the deploy workflow edits on
 * each PR, naming the commit it built. A skipped job posts nothing: a
 * docs-only PR's, a fork's, Dependabot's.
 */
export async function preview(
  pr: number,
  head: string,
  checks: readonly Check[],
  { github, clock }: Reader
): Promise<Preview> {
  if (
    checks.some(
      (check) => check.name === PREVIEW_JOB && check.state === "skipping"
    )
  ) {
    return { skipped: true };
  }
  const urls = await poll(WAITS.preview, clock, () => {
    try {
      refuseMoved(pr, head, github);
      const comment = deployComment(pr, github);
      if (!comment.includes(`Built from ${head}`)) return undefined;
      const [live, fixture] =
        comment.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/g) ?? [];
      return live && fixture ? { live, fixture } : undefined;
    } catch (error) {
      if (error instanceof Refusal) throw error;
      // Any failed read asks again.
      return undefined;
    }
  });
  return { skipped: false, urls };
}

/** The deploy workflow's comment, or "" until there is one. */
const deployComment = (pr: number, github: GitHub) =>
  github
    .comments(pr)
    .map(({ body }) => body)
    .findLast((body) => body.startsWith("<!-- deploy-preview -->")) ?? "";

/** The previews' addresses, if they were built from the head. */
export const builtUrls = (built: Preview | undefined) =>
  built && !built.skipped ? built.urls : undefined;

export const short = (sha: string) => sha.slice(0, 7);
