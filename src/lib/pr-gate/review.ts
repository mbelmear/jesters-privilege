// The review rule the PR gate check (check.ts) and `mark-ready` share: a PR's
// head needs a passed /code-review, recorded as a
// "Code review: passed at <sha>" comment (`npm run review-passed`). A head
// that adds only clean merges of main and version bumps keeps its review,
// recorded as a comment on that head for the post-merge audit
// (scripts/audit-merge.sh), which reads the line through
// scripts/last-reviewed-sha.sh; a test holds the two to the same reading.
import type { Association, Comment } from "./github";
import type { Gate } from "./pr-status";
import { refusing, type Action } from "./snapshot";

/** In the refusal of a head without a passed review, and in no other. */
export const UNREVIEWED = "but the last passed review is at";

const PASSED = /^Code review: passed at ([0-9a-f]{40})/;

// The associations with write access. Anyone can comment on a public repo,
// so only these accounts' reviews count.
const WRITERS: ReadonlySet<Association> = new Set([
  "OWNER",
  "MEMBER",
  "COLLABORATOR",
]);

/**
 * The comments from accounts with write access, the only ones whose reviews
 * count.
 */
const fromWriters = (comments: readonly Comment[]) =>
  comments.filter(({ association }) => WRITERS.has(association));

/** Each commit a "Code review: passed at <sha>" line in the comment names. */
const reviewedIn = (body: string) =>
  body.split("\n").flatMap((line) => PASSED.exec(line)?.[1] ?? []);

/** When the newest comment with a passed review that counts was posted. */
export const lastReviewedAt = (comments: readonly Comment[]) =>
  fromWriters(comments).findLast(({ body }) => reviewedIn(body).length)
    ?.createdAt;

/**
 * The commit the newest "Code review: passed at <sha>" line names, in any
 * comment.
 */
export function lastReviewed(comments: readonly string[]): string | undefined {
  return comments.flatMap(reviewedIn).at(-1);
}

/**
 * What to do when main and the head can't be fetched: check what's here, as a
 * command run from a checkout does, or throw, as the PR gate check does, whose
 * fresh clone has nothing of the PR's to check.
 */
export type FetchFailed = "check what's here" | "throw";

/**
 * Passes a head the newest passed review names, or one only clean merges of
 * main and version bumps follow, recording that review on the head. Otherwise
 * refuses, saying which commits still need a review.
 */
export function requireReview(
  pr: number,
  head: string,
  action: Action,
  { github, git, err }: Gate,
  fetchFailed: FetchFailed = "check what's here"
) {
  const comments = github.comments(pr);
  const reviewed = lastReviewed(fromWriters(comments).map(({ body }) => body));
  if (reviewed === head) return;
  if (reviewed) {
    // Unfetched, a merge of newer main looks like commits of the PR's own,
    // and the check below refuses.
    if (!git.fetch(head)) {
      if (fetchFailed === "throw") {
        throw new Error(`couldn't fetch main and ${head}`);
      }
      err(`Couldn't fetch main and ${head}; checking what's here.`);
    }
    if (git.sinceReview(reviewed, head) === "clean merges") {
      const carried = `Code review: passed at ${head} (carried over from ${reviewed}: only clean merges of main and version bumps since)`;
      // The PR gate workflow posts it as github-actions[bot], which isn't a
      // writer, so the next run carries the same review again: once is enough.
      // A new comment, not an edit of the last: the audit reads the newest
      // passed line, and an edited comment keeps its place among the rest.
      if (!comments.some(({ body }) => body === carried)) {
        github.comment(pr, carried);
      }
      return;
    }
  }
  // Review only the new commits, unless a rebase dropped the reviewed one.
  const since =
    reviewed && git.isAncestor(reviewed, head) ? reviewed : "origin/main";
  throw refusing(
    action,
    pr,
    `head is ${head}, ${UNREVIEWED} ${reviewed ?? "no commit"}.`,
    `Review it (docs/merging.md) with ${since} as the fixed point, then: npm run review-passed -- ${pr} ${head}`
  );
}
