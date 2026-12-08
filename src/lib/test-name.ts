/** A browser test, from what Playwright knows of it. */
export interface NamedTest {
  project: string;
  /** Relative to the repo, as Playwright's summary prints it. */
  file: string;
  line: number;
  column: number;
  /** Its describe blocks, then its own title. */
  titles: string[];
}

/** The test as Playwright's summary names a failed one. */
export function testName(test: NamedTest): string {
  const name = [`${test.file}:${test.line}:${test.column}`, ...test.titles];
  return `[${test.project}] ${name.join(" › ")}`;
}
