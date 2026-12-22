// The PR gate's GitHub (src/lib/pr-gate/github.ts), built from `gh`.
import {
  ASSOCIATIONS,
  CHECK_STATES,
  COMMIT_STATES,
  Disconnected,
  GATE_STATUS,
  PR_STATES,
  type Association,
  type Check,
  type CheckState,
  type CommitStatus,
  type GitHub,
  type PrContents,
  type PrState,
} from "@/lib/pr-gate/github";
import { gh, ghLoud, ghQuiet } from "./failed-run";

// What gh prints when it can't reach GitHub, rather than GitHub answering.
const DROPPED = /error connecting to|dial tcp|connection reset|timeout|EOF/;

// What execFileSync's error kept of gh's output.
const printed = (error: unknown, stream: "stdout" | "stderr") =>
  error instanceof Error && stream in error
    ? String(Reflect.get(error, stream) ?? "")
    : "";

/**
 * Throws Disconnected if gh's error says it couldn't reach GitHub, so a poll
 * asks again.
 */
function throwIfDropped(error: unknown) {
  const stderr = printed(error, "stderr");
  if (DROPPED.test(stderr)) throw new Disconnected(stderr.trim());
}

/** A quiet read's error, saying gh's own error, which it kept from printing. */
const quietError = (command: string, error: unknown) =>
  new Error(
    `${command}: ${printed(error, "stderr").trim() || (error instanceof Error ? error.message : "")}`,
    { cause: error }
  );

/**
 * The exit code of a gh that failed, as execFileSync's error keeps it;
 * undefined for any other error. Through gh or ghLoud, gh has already said
 * its error.
 */
export function ghExit(error: unknown): number | undefined {
  const status: unknown =
    error instanceof Error ? Reflect.get(error, "status") : undefined;
  return typeof status === "number" ? status : undefined;
}

/**
 * Says an error by its first line, unless gh failed, which said its own
 * error through gh or ghLoud.
 */
export function sayUnlessGh(error: unknown, err: (line: string) => void) {
  if (ghExit(error) !== undefined) return;
  const message = error instanceof Error ? error.message : String(error);
  err(message.split("\n")[0] ?? "");
}

const isCheckState = (bucket: string): bucket is CheckState =>
  CHECK_STATES.some((state) => state === bucket);
const isPrState = (state: string): state is PrState =>
  PR_STATES.some((known) => known === state);

const isCommitState = (state: string): state is CommitStatus["state"] =>
  COMMIT_STATES.some((known) => known === state);

const tabbed = (output: string) =>
  output
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));

// Reads gh's JSON field by field, throwing on a shape it doesn't know: a
// check that read nothing would pass a PR it should refuse.
type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function field<T>(
  json: unknown,
  key: string,
  is: (value: unknown) => value is T
): T {
  const value = isJson(json) ? json[key] : undefined;
  if (!is(value)) {
    throw new Error(`gh pr view gave ${key} as ${JSON.stringify(value)}`);
  }
  return value;
}

const isString = (value: unknown): value is string => typeof value === "string";
const isAssociation = (value: unknown): value is Association =>
  ASSOCIATIONS.some((known) => known === value);
const isNumber = (value: unknown): value is number => typeof value === "number";
const isList = (value: unknown): value is unknown[] => Array.isArray(value);
const isBody = (value: unknown): value is string | null =>
  value === null || isString(value);

export const ghGitHub: GitHub = {
  pullRequest(pr) {
    const [state = "", branch = "", head = ""] =
      tabbed(
        gh(
          "pr",
          "view",
          String(pr),
          "--json=state,headRefName,headRefOid",
          "--jq=[.state, .headRefName, .headRefOid] | @tsv"
        )
      )[0] ?? [];
    if (!isPrState(state)) {
      throw new Error(`gh pr view gave #${pr} an unknown state: ${state}`);
    }
    return { state, branch, head };
  },

  head(pr) {
    try {
      return ghQuiet(
        "pr",
        "view",
        String(pr),
        "--json=headRefOid",
        "--jq=.headRefOid"
      ).trim();
    } catch (error) {
      throwIfDropped(error);
      throw quietError(`gh pr view ${pr} --json=headRefOid`, error);
    }
  },

  checks(pr) {
    let rows: string;
    try {
      rows = ghQuiet(
        "pr",
        "checks",
        String(pr),
        "--json=name,bucket,link,description",
        "--jq=.[] | [.name, .bucket, .link, .description] | @tsv"
      );
    } catch (error) {
      throwIfDropped(error);
      if (printed(error, "stderr").includes("no checks reported")) return [];
      // gh exits 8 while any is pending and 1 once any failed, having printed
      // them.
      rows = printed(error, "stdout");
      if (!rows.trim()) throw quietError(`gh pr checks ${pr}`, error);
    }
    return tabbed(rows).map(
      ([name = "", bucket = "", link = "", description = ""]): Check => {
        if (!isCheckState(bucket)) {
          throw new Error(
            `gh pr checks gave ${name} an unknown state: ${bucket}`
          );
        }
        // A job's is empty.
        return description
          ? { name, state: bucket, link, description }
          : { name, state: bucket, link };
      }
    );
  },

  contents(pr): PrContents {
    const read: unknown = JSON.parse(
      gh(
        "pr",
        "view",
        String(pr),
        "--json=title,body,closingIssuesReferences,commits,files"
      )
    );
    return {
      title: field(read, "title", isString),
      body: field(read, "body", isBody) ?? "",
      closingIssues: field(read, "closingIssuesReferences", isList).map(
        (issue) => field(issue, "number", isNumber)
      ),
      // gh splits a message at its first line, dropping the blank line after
      // it, and cuts a long first line with "…", which then also opens the
      // body; rejoined, a keyword cut in two reads whole.
      commitMessages: field(read, "commits", isList).map((commit) =>
        `${field(commit, "messageHeadline", isString)}\n${field(commit, "messageBody", isString)}`.replace(
          "…\n…",
          ""
        )
      ),
      files: field(read, "files", isList).map((file) =>
        field(file, "path", isString)
      ),
    };
  },

  comment(pr, body) {
    ghLoud("pr", "comment", String(pr), `--body=${body}`);
  },

  addLabel(pr, label) {
    ghLoud("pr", "edit", String(pr), `--add-label=${label}`);
  },

  comments(pr) {
    let read: string;
    try {
      read = ghQuiet(
        "pr",
        "view",
        String(pr),
        "--json=comments",
        "--jq=[.comments[] | {body, association: .authorAssociation, createdAt}]"
      );
    } catch (error) {
      throw quietError(`gh pr view ${pr} --json=comments`, error);
    }
    const json: unknown = JSON.parse(read);
    if (!isList(json)) {
      throw new Error(`gh pr view gave comments as ${JSON.stringify(json)}`);
    }
    // A comment read without its association would drop a review that counts.
    return json.map((comment) => ({
      body: field(comment, "body", isString),
      association: field(comment, "association", isAssociation),
      createdAt: field(comment, "createdAt", isString),
    }));
  },

  setStatus(sha, { state, description, targetUrl }) {
    gh(
      "api",
      "--method=POST",
      `repos/{owner}/{repo}/statuses/${sha}`,
      "-f",
      `state=${state}`,
      "-f",
      `context=${GATE_STATUS}`,
      "-f",
      `description=${description}`,
      "-f",
      `target_url=${targetUrl}`
    );
  },

  gateRun(head) {
    const [run] = tabbed(
      ghQuiet(
        "api",
        "-X",
        "GET",
        "repos/{owner}/{repo}/actions/workflows/pr-gate.yml/runs",
        "-f",
        `head_sha=${head}`,
        "-f",
        "per_page=1",
        "--jq=.workflow_runs[] | [.conclusion // .status, .html_url] | @tsv"
      )
    );
    if (!run) return undefined;
    const [state = "", link = ""] = run;
    return { state, link };
  },

  gateStatusNow(head) {
    const path = `repos/{owner}/{repo}/commits/${head}/status`;
    let read: string;
    try {
      // The combined status keeps each context's newest.
      read = ghQuiet(
        "api",
        path,
        `--jq=.statuses[] | select(.context == "${GATE_STATUS}") | [.state, .updated_at, .description] | @tsv`
      ).trim();
    } catch (error) {
      throw quietError(`gh api ${path}`, error);
    }
    if (!read) return undefined;
    const [state = "", setAt = "", description = ""] = read.split("\t");
    if (!isCommitState(state)) {
      throw new Error(
        `gh api gave ${GATE_STATUS}'s status an unknown state: ${state}`
      );
    }
    return { state, setAt, description };
  },

  jobLog(repo, job) {
    return ghQuiet(
      "api",
      "--allow-escape-sequences",
      `repos/${repo}/actions/jobs/${job}/logs`
    );
  },

  mainCheck(name) {
    return ghQuiet(
      "api",
      "-X",
      "GET",
      "repos/{owner}/{repo}/commits/main/check-runs",
      "-f",
      `check_name=${name}`,
      `--jq=if (.check_runs | length) == 0 then "none" else .check_runs | max_by(.started_at) | .conclusion // "pending" end`
    ).trim();
  },
};
