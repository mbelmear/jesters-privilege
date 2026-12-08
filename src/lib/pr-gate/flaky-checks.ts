// The browser tests that passed only on a retry, which don't fail their check.
import { flakyTests } from "@/lib/flaky-tests";
import type { Check, GitHub } from "./github";
import { jobLines } from "./job-log";

// CI's browser jobs, by their `name:` in .github/workflows/ci.yml.
export const BROWSER_JOB = /^Playwright\b/;

/**
 * The report's lines: each such test, and any passed job's log that couldn't
 * be read. failed-checks.ts says so of a failed job's.
 */
export function flakyTestReport(
  checks: readonly Check[],
  github: GitHub
): string[] {
  return checks
    .filter(
      ({ name, state }) =>
        (state === "pass" || state === "fail") && BROWSER_JOB.test(name)
    )
    .flatMap((check) => {
      const lines = jobLines(check, github);
      if (lines === "no job") return [];
      if (lines === "unreadable") {
        return check.state === "fail"
          ? []
          : [
              `Couldn't read ${check.name}'s log for tests that passed on a retry: ${check.link}`,
            ];
      }
      return flakyTests(lines.join("\n"));
    });
}
