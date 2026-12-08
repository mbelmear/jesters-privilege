import path from "node:path";
import type { FullConfig, TestCase } from "@playwright/test/reporter";
import type { NamedTest } from "@/lib/test-name";

/** What a reporter names a test by (src/lib/test-name.ts). */
export const namedTest = (config: FullConfig, test: TestCase): NamedTest => ({
  project: test.parent.project()?.name ?? "",
  file: path.relative(
    path.dirname(config.configFile ?? process.cwd()),
    test.location.file
  ),
  line: test.location.line,
  column: test.location.column,
  // Past the root, project and file suites.
  titles: test.titlePath().slice(3),
});
