// An in-memory GitHub for the PR gate's tests. A test sets what GitHub shows
// and changes it as the gate waits (fakeClock's onSleep).
import {
  Disconnected,
  type Association,
  type Check,
  type Comment,
  type CommitStatus,
  type GateRun,
  type GateStatusNow,
  type GitHub,
  type PrContents,
  type PullRequest,
} from "./github";

export class FakeGitHub implements GitHub {
  /** Every check but the `PR gate` status. */
  checkList: Check[] = [];
  /**
   * The `PR gate` status, shown beside the checks once there are any; unset,
   * none was set. Made up: passed unless a test says otherwise.
   */
  gateStatus?: Check = { name: "PR gate", state: "pass", link: "" };
  /**
   * When the gate status was last set. Made up: after every comment, unless a
   * test says otherwise.
   */
  gateStatusTime?: string = "2026-06-01T00:00:00Z";
  /**
   * A gate status set since the checks were read, which only a read of the
   * status itself shows.
   */
  newerGateStatus?: GateStatusNow;
  /** The PR gate workflow's newest run on the head, if it has one. */
  newestGateRun?: GateRun;
  /** A read of that run throws this, if set. */
  gateRunFails?: Error;
  /** Every comment, those the gate posts included. */
  commentBodies: string[] = [];
  /**
   * Each comment's author association, by body. Made up: OWNER unless set
   * here, as Michael posts the reviews.
   */
  associations: Record<string, Association> = {};
  /**
   * Each comment's time, by body. Made up: before the gate status, unless set
   * here.
   */
  commentTimes: Record<string, string> = {};
  /** A read of the comments throws this, if set. */
  commentsFail?: Error;
  /** Every status the gate set, in order. */
  statuses: (CommitStatus & { sha: string })[] = [];
  /** The labels the gate added. */
  labels: string[] = [];
  /** Made up. */
  prContents: PrContents = {
    title: "A ticket (#158)",
    body: "Closes #158.",
    closingIssues: [158],
    commitMessages: ["Ticket"],
    files: ["ticket.md"],
  };
  /** Logs by job id; a job missing here can't be read. */
  logs: Record<string, string> = {};
  /** How main's head ran each check; a check missing here can't be read. */
  main: Record<string, string> = {};
  /** How many reads of the checks drop their connection before one connects. */
  dropped = 0;
  /** As `dropped`, for reads of the head alone. */
  droppedHeads = 0;
  /** A read of the head alone throws this, if set. */
  headFails?: Error;

  constructor(public pr: PullRequest) {}

  pullRequest(): PullRequest {
    return { ...this.pr };
  }

  head(): string {
    if (this.headFails) throw this.headFails;
    if (this.droppedHeads > 0) {
      this.droppedHeads -= 1;
      // Made up, in gh's wording.
      throw new Disconnected("error connecting to api.github.com");
    }
    return this.pr.head;
  }

  checks(): Check[] {
    if (this.dropped > 0) {
      this.dropped -= 1;
      // Made up, in gh's wording.
      throw new Disconnected("error connecting to api.github.com");
    }
    const gate =
      this.checkList.length && this.gateStatus ? [this.gateStatus] : [];
    return [...this.checkList, ...gate].map((check) => ({ ...check }));
  }

  gateRun(): GateRun | undefined {
    if (this.gateRunFails) throw this.gateRunFails;
    return this.newestGateRun;
  }

  gateStatusNow(): GateStatusNow | undefined {
    if (this.newerGateStatus) return this.newerGateStatus;
    if (!this.gateStatus || !this.gateStatusTime) return undefined;
    const { state, description = "" } = this.gateStatus;
    return {
      state: state === "fail" ? "failure" : "success",
      setAt: this.gateStatusTime,
      description,
    };
  }

  contents(): PrContents {
    return structuredClone(this.prContents);
  }

  comments(): Comment[] {
    if (this.commentsFail) throw this.commentsFail;
    return this.commentBodies.map((body) => ({
      body,
      association: this.associations[body] ?? "OWNER",
      // Made up: before the gate status's default.
      createdAt: this.commentTimes[body] ?? "2026-01-01T00:00:00Z",
    }));
  }

  comment(_pr: number, body: string): void {
    this.commentBodies.push(body);
  }

  addLabel(_pr: number, label: string): void {
    this.labels.push(label);
  }

  setStatus(sha: string, status: CommitStatus): void {
    this.statuses.push({ sha, ...status });
  }

  jobLog(repo: string, job: string): string {
    const log = this.logs[job];
    // Made up.
    if (log === undefined) throw new Error(`HTTP 404: ${repo} job ${job}`);
    return log;
  }

  mainCheck(name: string): string {
    const conclusion = this.main[name];
    // Made up.
    if (conclusion === undefined) throw new Error(`HTTP 500: ${name}`);
    return conclusion;
  }
}
