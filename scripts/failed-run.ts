// The `gh` wiring a failed run's report shares: which runs failed, how a run's
// jobs ended, their logs, and the one open issue that tracks the failure. Used
// by report-nightly, report-deploy and episode-writer; the PR gate's GitHub
// (pr-gate-github.ts) runs gh through gh, ghQuiet and ghLoud.
import { execFileSync } from "node:child_process";

const GH = { encoding: "utf8", maxBuffer: 1 << 28 } as const;

export const gh = (...args: string[]) => execFileSync("gh", args, GH);

/**
 * As gh, but its errors stay in the error thrown rather than printing: for a
 * read that's polled, or whose failure the caller reports itself.
 */
export const ghQuiet = (...args: string[]) =>
  execFileSync("gh", args, { ...GH, stdio: ["ignore", "pipe", "pipe"] });

/**
 * As gh, but printing what gh prints to the terminal: the URL of what it
 * changed.
 */
export const ghLoud = (...args: string[]) => {
  execFileSync("gh", args, { ...GH, stdio: ["ignore", "inherit", "inherit"] });
};

/**
 * A workflow's failed runs on main, newest first: where a --dry-run finds the
 * run to report. A scheduled run is always on main, so `event: "schedule"`
 * narrows rather than widens.
 */
export function failedRunsOnMain(
  workflow: string,
  { limit, event }: { readonly limit: number; readonly event?: "schedule" }
): string[] {
  return gh(
    "run",
    "list",
    `--workflow=${workflow}`,
    "--status=failure",
    "--branch=main",
    ...(event ? [`--event=${event}`] : []),
    `--limit=${limit}`,
    "--json=databaseId",
    "--jq=.[].databaseId"
  )
    .split("\n")
    .filter(Boolean);
}

export type Job = { readonly id: string; readonly name: string };

function jobsThatEnded(
  runId: string,
  conclusion: "failure" | "success"
): Job[] {
  return gh(
    "api",
    "--paginate",
    `repos/{owner}/{repo}/actions/runs/${runId}/jobs`,
    `--jq=.jobs[] | select(.conclusion == "${conclusion}") | "\\(.id)\\t\\(.name)"`
  )
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [id = "", name = ""] = line.split("\t");
      return { id, name };
    });
}

export const failedJobs = (runId: string) => jobsThatEnded(runId, "failure");
export const passedJobs = (runId: string) => jobsThatEnded(runId, "success");

// Logs job by job: a report can run inside the failed run, and `gh run view
// --log-failed` refuses a run still in progress. A report without names still
// beats no report, so unreadable logs don't stop it.
export function jobLogs(jobs: readonly Job[]): string {
  try {
    return jobs
      .map((job) =>
        gh(
          "api",
          "--allow-escape-sequences",
          `repos/{owner}/{repo}/actions/jobs/${job.id}/logs`
        )
      )
      .join("\n");
  } catch (error: unknown) {
    console.log(
      `::warning::Can't read the failed jobs' logs: ${String(error)}`
    );
    return "";
  }
}

export function runUrl(runId: string): string {
  return gh("run", "view", runId, "--json=url", "--jq=.url").trim();
}

function openIssue(title: string): string {
  // The search matches loosely, so the title is checked exactly.
  return gh(
    "issue",
    "list",
    "--state=open",
    `--search=${title} in:title`,
    "--json=number,title",
    // Quoted as JSON, which jq reads: an Episode's title may hold quotes.
    `--jq=map(select(.title == ${JSON.stringify(title)}))[0].number // empty`
  ).trim();
}

/** Opens an issue with this title, or adds to the one already open. */
export function fileReport(title: string, report: string, dryRun: boolean) {
  const open = openIssue(title);

  if (dryRun) {
    console.log(open ? `Would comment on #${open}:` : "Would open an issue:");
    console.log(report);
  } else if (open) {
    gh("issue", "comment", open, `--body=${report}`);
  } else {
    gh(
      "issue",
      "create",
      `--title=${title}`,
      `--body=${report}`,
      "--label=needs-triage"
    );
  }
}

/** Closes the open issue with this title, if there is one. */
export function closeReport(title: string, comment: string) {
  const open = openIssue(title);
  if (open) gh("issue", "close", open, `--comment=${comment}`);
}
