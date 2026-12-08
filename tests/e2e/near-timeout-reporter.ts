// Names each test that passed using most of its time (src/lib/near-timeout.ts),
// as a ::warning:: on a pull request. Nightly sets NEAR_TIMEOUT_FAILS, so there
// it's an ::error:: that fails the run, and the failure report files it (#199).
import type {
  FullConfig,
  Reporter,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";
import { nearTimeout, nearTimeoutLine } from "@/lib/near-timeout";
import { annotate } from "./annotate";
import { namedTest } from "./named-test";

export default class NearTimeoutReporter implements Reporter {
  private config?: FullConfig;
  private lines: string[] = [];

  onBegin(config: FullConfig) {
    this.config = config;
  }

  onTestEnd(test: TestCase, result: TestResult) {
    // Playwright sets test.timeout to the test's own, after test.setTimeout.
    const attempt = {
      status: result.status,
      duration: result.duration,
      timeout: test.timeout,
    };
    if (!this.config || !nearTimeout(attempt)) return;
    this.lines.push(
      nearTimeoutLine({ ...attempt, ...namedTest(this.config, test) })
    );
  }

  async onEnd() {
    return annotate(this.lines, process.env.NEAR_TIMEOUT_FAILS === "true");
  }

  printsToStdio() {
    return false;
  }
}
