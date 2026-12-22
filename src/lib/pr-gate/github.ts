// What the PR gate asks GitHub. Production builds it from `gh`
// (scripts/pr-gate-github.ts); tests pass FakeGitHub, so `gh` never runs in the
// gate's tests (#164).

export const PR_STATES = ["OPEN", "CLOSED", "MERGED"] as const;
export type PrState = (typeof PR_STATES)[number];

export type PullRequest = {
  state: PrState;
  branch: string;
  /** The head commit's full SHA. */
  head: string;
};

/** As `gh pr checks` buckets them. */
export const CHECK_STATES = [
  "pass",
  "fail",
  "pending",
  "skipping",
  "cancel",
] as const;
export type CheckState = (typeof CHECK_STATES)[number];

/** What merging a PR would carry: its text, what it closes, and its files. */
export type PrContents = {
  title: string;
  /** "" when it has none. */
  body: string;
  /** The issues GitHub links it to close (closingIssuesReferences). */
  closingIssues: number[];
  /** Each commit's whole message, which the squash merge's body carries. */
  commitMessages: string[];
  /** Every path it changes. */
  files: string[];
};

export type Check = {
  name: string;
  state: CheckState;
  link: string;
  /** A status's one line, such as why the gate refused; a job has none. */
  description?: string;
};

/**
 * How a comment's author is associated with the repository, as GitHub's API
 * names it.
 */
export const ASSOCIATIONS = [
  "OWNER",
  "MEMBER",
  "COLLABORATOR",
  "CONTRIBUTOR",
  "FIRST_TIME_CONTRIBUTOR",
  "FIRST_TIMER",
  "MANNEQUIN",
  "NONE",
] as const;
export type Association = (typeof ASSOCIATIONS)[number];

/**
 * A PR comment, with its author's association: OWNER, MEMBER and COLLABORATOR
 * have write access; anyone can comment on a public repo, as the rest.
 */
export type Comment = {
  body: string;
  association: Association;
  /** When it was posted, as GitHub's ISO 8601 time. */
  createdAt: string;
};

/** The states the gate sets; GitHub's fourth, "error", it never does. */
export const COMMIT_STATES = ["pending", "success", "failure"] as const;

/** A commit status, which a required status check reads by its context. */
export type CommitStatus = {
  state: (typeof COMMIT_STATES)[number];
  /** One short line; the check cuts it to 140 characters (check.ts). */
  description: string;
  /** Where the status links: the run that set it. */
  targetUrl: string;
};

/** The status's context, which main's ruleset requires by this name. */
export const GATE_STATUS = "PR gate";

/** The PR gate workflow's job, which sets GATE_STATUS. */
export const GATE_JOB = "Set the PR gate status";

/** The `PR gate` status on a head, all from one read. */
export type GateStatusNow = Pick<CommitStatus, "state" | "description"> & {
  /** When it was set, as GitHub's ISO 8601 time. */
  setAt: string;
};

/** A run of the PR gate workflow. */
export type GateRun = {
  /**
   * Its conclusion, such as "success" or "startup_failure", or its status until
   * it has one.
   */
  state: string;
  link: string;
};

export interface GitHub {
  pullRequest(pr: number): PullRequest;
  /**
   * The PR's head alone, for a poll: a dropped connection throws Disconnected.
   */
  head(pr: number): string;
  /** Every check on the PR's head; none before CI starts. */
  checks(pr: number): Check[];
  contents(pr: number): PrContents;
  /** Each comment, oldest first. */
  comments(pr: number): Comment[];
  comment(pr: number, body: string): void;
  addLabel(pr: number, label: string): void;
  /** Sets the `PR gate` status on a commit. */
  setStatus(sha: string, status: CommitStatus): void;
  /**
   * The PR gate workflow's newest run that a change to the PR started on this
   * head. A run a comment started is on main's head, so it isn't found here.
   */
  gateRun(head: string): GateRun | undefined;
  /** The `PR gate` status on this head as it is now; none if it has none. */
  gateStatusNow(head: string): GateStatusNow | undefined;
  /** A job's log, as the jobs API serves it. */
  jobLog(repo: string, job: string): string;
  /**
   * How main's head last ran a check: its conclusion (such as "failure" or
   * "success"), "pending" while it runs, or "none" if it hasn't run it.
   */
  mainCheck(name: string): string;
}

/** `gh` couldn't reach GitHub: a dropped connection or a laptop's sleep. */
export class Disconnected extends Error {}
