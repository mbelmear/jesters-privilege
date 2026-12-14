// Names each test that passed with an UNCHECKED note
// (src/lib/unchecked-tests.ts): a ::warning:: in CI, Nightly included, since
// failing there would only bring back the flake the note replaced; a plain
// line locally.
import type {
  FullConfig,
  Reporter,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";
import { uncheckedLines } from "@/lib/unchecked-tests";
import { annotate } from "./annotate";
import { namedTest } from "./named-test";

export default class UncheckedReporter implements Reporter {
  private config?: FullConfig;
  private lines: string[] = [];

  onBegin(config: FullConfig) {
    this.config = config;
  }

  onTestEnd(test: TestCase, result: TestResult) {
    if (!this.config) return;
    this.lines.push(...uncheckedLines(namedTest(this.config, test), result));
  }

  async onEnd() {
    if (process.env.CI) return annotate(this.lines, false);
    for (const line of this.lines) console.log(line);
  }

  printsToStdio() {
    return false;
  }
}
