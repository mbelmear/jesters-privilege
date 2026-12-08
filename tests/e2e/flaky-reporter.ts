// Names each test that failed and then passed on a retry
// (src/lib/flaky-tests.ts), as a ::warning:: on a pull request. Nightly sets
// FLAKY_FAILS, so there it's an ::error:: that fails the run, and the failure
// report files it.
import type { FullConfig, Reporter, Suite } from "@playwright/test/reporter";
import { flakyLine } from "@/lib/flaky-tests";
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
            error: test.results[0]?.error?.message ?? "",
          })
        );
  }

  async onEnd() {
    const fails = process.env.FLAKY_FAILS === "true";
    const lines = this.lines();
    for (const line of lines) {
      console.log(`::${fails ? "error" : "warning"}::${line}`);
    }
    if (fails && lines.length) return { status: "failed" as const };
  }

  printsToStdio() {
    return false;
  }
}
