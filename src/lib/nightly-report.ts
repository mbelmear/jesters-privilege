// What a failed scheduled Nightly tells the tracker
// (scripts/report-nightly.ts): nobody reads a red run in the Actions tab, so it
// opens an issue.
import { EMAIL_ROUTING_FAILURE } from "./email-routing-check";
import { flakyTests } from "./flaky-tests";
import { NEAR_TIMEOUT } from "./near-timeout";
import { PASSAGE_FAILURE } from "./passage-check";
import { TERMINAL_COLOR } from "./terminal-color";

export const NIGHTLY_ISSUE_TITLE = "Nightly is failing";

/**
 * The zizmor job's `name:` in .github/workflows/nightly.yml, as GitHub's API
 * lists it.
 */
export const ZIZMOR_JOB = "zizmor (online)";

// The heading of Playwright's closing summary. Failures' details come first,
// and they name a test that passed on a retry too, so only this is read.
const FAILED_HEADING = /\s\d+ failed\s*$/;
// A spec is named from the Playwright config's folder, so it's matched by its
// file, wherever the specs live.
const LISTED_TEST = /(\[[a-z]+-[a-z]+\]) › (\S+\.spec\.ts:\d+:\d+ › .+?)\s*$/;

/** Each test a job's log lists as failed, as its closing summary lists them. */
export function failedTests(log: string): string[] {
  const lines = log.replace(TERMINAL_COLOR, "").split("\n");
  const start = lines.findIndex((line) => FAILED_HEADING.test(line));
  if (start === -1) return [];
  const tests: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const listed = LISTED_TEST.exec(line);
    if (!listed) break;
    tests.push(`${listed[1]} ${listed[2]}`);
  }
  return tests;
}

const TIMESTAMP = /^\d{4}-\d\d-\d\dT\S+Z ?/;

/**
 * A failed test's first error, from its detail ("1) [project] › test", then
 * the error), so a timeout reads as one: #199's "keeps its contrast" failed
 * on a timeout, not on contrast.
 */
function firstError(log: string, test: string): string | undefined {
  const heading = `) ${test.replace(/^(\[[a-z]+-[a-z]+\]) /, "$1 › ")}`;
  const lines = log
    .replace(TERMINAL_COLOR, "")
    .split("\n")
    .map((line) => line.replace(TIMESTAMP, "").trim());
  const start = lines.findIndex((line) => line.endsWith(heading));
  if (start === -1) return undefined;
  return lines.slice(start + 1).find((line) => line !== "");
}

/** Each ::error:: line in a job's log that starts with the given words. */
function errorsStarting(words: string, log: string): string[] {
  const error = new RegExp(`##\\[error\\](${words}: .+?)\\s*$`);
  return log
    .replace(TERMINAL_COLOR, "")
    .split("\n")
    .flatMap((line) => error.exec(line)?.[1] ?? []);
}

/**
 * The issue text for a failed run, from the logs of its failed jobs and their
 * names.
 */
export function nightlyReport(
  runUrl: string,
  log: string,
  failedJobNames: readonly string[] = []
): string {
  const tests = failedTests(log).map((test) => {
    const error = firstError(log, test);
    return error ? `${test}: ${error}` : test;
  });
  const nearTimeout = errorsStarting(NEAR_TIMEOUT, log);
  const flaky = flakyTests(log.replace(TERMINAL_COLOR, ""));
  const emailRouting = errorsStarting(EMAIL_ROUTING_FAILURE, log);
  const passage = errorsStarting(PASSAGE_FAILURE, log);
  const named = [
    ...tests,
    ...nearTimeout,
    ...flaky,
    ...emailRouting,
    ...passage,
  ];
  const zizmor = failedJobNames.includes(ZIZMOR_JOB);
  // zizmor's job has no tests, so it never needs the "No test is named" line.
  const otherJobs = failedJobNames.filter((name) => name !== ZIZMOR_JOB);
  const failures = [
    ...named,
    ...(zizmor
      ? [`${ZIZMOR_JOB} flagged a workflow or action under .github.`]
      : []),
  ];
  const noTestNamed = (): string[] => {
    if (named.length) return [];
    if (otherJobs.length) {
      return [
        `No test is named in the failed jobs' logs (${otherJobs.join(", ")}): a job failed outside a test, stopped before its tests finished, or its log couldn't be read.`,
      ];
    }
    if (zizmor) return [];
    return [
      "No test is named: the run stopped before its tests finished, or its logs couldn't be read.",
    ];
  };
  return [
    `Nightly failed: ${runUrl}`,
    "",
    ...(failures.length
      ? [failures.map((failure) => `- ${failure}`).join("\n"), ""]
      : []),
    ...noTestNamed().flatMap((line) => [line, ""]),
    ...(nearTimeout.length
      ? [
          "A test near its timeout passed this time and fails on a slower runner. CODING_STANDARDS.md, Browser tests, says how to give it the time it needs.",
        ]
      : []),
    ...(flaky.length
      ? [
          "A test that passed on a retry fails now and then, and a pull request's CI stays green over it: file a ticket for its cause, or fix it here.",
        ]
      : []),
    ...(emailRouting.length
      ? [
          "docs/deploy.md, Account prerequisites, says how Email Routing should be set up in the Cloudflare dashboard.",
        ]
      : []),
    ...(passage.length
      ? [
          "docs/deploy.md, Passage endpoint, says what each of its errors means. `npm run passage-check` asks it again.",
        ]
      : []),
    ...(zizmor
      ? [
          "zizmor's job log names each finding. Update the flagged action, or judge the finding safe and add an inline `# zizmor: ignore[rule]` with its reason: docs/testing.md, Formatting, linting, and types, explains both.",
        ]
      : []),
    "If it passes locally but not in CI, docs/testing.md says where to look first. Close this once Nightly passes again.",
  ].join("\n");
}
