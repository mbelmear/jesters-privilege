// Names each test that failed and then passed on a retry
// (src/lib/flaky-tests.ts), as a ::warning:: on a pull request. Nightly sets
// FLAKY_FAILS, so there it's an ::error:: that fails the run, and the failure
// report files it. In CI it also sets the step output flaky=true, so the job
// keeps its HTML report, as it does on a failure: a green run otherwise
// discards the only record of the failed attempt (#324).
import { appendFileSync } from "node:fs";
import type { FullConfig, Reporter, Suite } from "@playwright/test/reporter";
import { flakyLine } from "@/lib/flaky-tests";
import { annotate } from "./annotate";
import { namedTest } from "./named-test";

export default class FlakyReporter implements Reporter {
  private lines: () => string[] = () => [];

  onBegin(config: FullConfig, suite: Suite) {
    // Read at the end, once each test has its outcome.
    this.lines = () =>
      suite
        .allTests()
        .filter((test) => test.outcome() === "flaky")
        .map((test) =>
          flakyLine({
            ...namedTest(config, test),
            error:
              test.results.find(({ error }) => error)?.error?.message ?? "",
          })
        );
  }

  async onEnd() {
    const lines = this.lines();
    const output = process.env.GITHUB_OUTPUT;
    if (output && lines.length) appendFileSync(output, "flaky=true\n");
    return annotate(lines, process.env.FLAKY_FAILS === "true");
  }

  printsToStdio() {
    return false;
  }
}
