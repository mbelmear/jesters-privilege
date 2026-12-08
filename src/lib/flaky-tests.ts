// CI retries a failed browser test, so one that fails now and then leaves its
// run green: 2 of 16 green runs checked in #312's retro had one, and nobody
// had seen either (#324). tests/e2e/flaky-reporter.ts names each in the log,
// which pr-status and the Nightly issue read it from.
import { TERMINAL_COLOR } from "./terminal-color";
import { testName, type NamedTest } from "./test-name";

const FLAKY = "Passed on a retry";
// The runner prints ::warning:: and ::error:: lines this way.
const NAMED = new RegExp(`##\\[(?:warning|error)\\](${FLAKY}: .+?)\\s*$`);

/** The test, and the first line of the error it first failed with, if any. */
export function flakyLine({
  error,
  ...test
}: NamedTest & { error: string }): string {
  const [first = ""] = error.replace(TERMINAL_COLOR, "").trim().split("\n");
  return `${FLAKY}: ${testName(test)}${first && `: ${first}`}`;
}

/** Each line the reporter printed, from a job's log. */
export const flakyTests = (log: string): string[] =>
  log.split("\n").flatMap((line) => NAMED.exec(line)?.[1] ?? []);
