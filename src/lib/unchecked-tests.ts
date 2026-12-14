// A browser test that can't decide on a run passes with an UNCHECKED note
// rather than failing: the mobile menu's reduced-motion test, when CI's WebKit
// draws no frame within half its 200 ms slide (#351). CI keeps no report of a
// green run with no flaky test, so tests/e2e/unchecked-reporter.ts names each
// such test in the log, and prints it locally, where a repeated run counts how
// many checked.
import { testName, type NamedTest } from "./test-name";

/** The annotation type a test adds when its run checked nothing. */
export const UNCHECKED = "unchecked";

type Attempt = {
  status: string;
  annotations: readonly { type: string; description?: string }[];
};

/** A line for each UNCHECKED note on an attempt that passed. */
export const uncheckedLines = (test: NamedTest, attempt: Attempt): string[] =>
  attempt.status === "passed"
    ? attempt.annotations
        .filter(({ type }) => type === UNCHECKED)
        .map(
          ({ description }) =>
            `Passed unchecked: ${testName(test)}${description ? `: ${description}` : ""}`
        )
    : [];
