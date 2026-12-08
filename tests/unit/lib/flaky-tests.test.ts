import { flakyLine, flakyTests } from "@/lib/flaky-tests";

const TEST = {
  project: "webkit-desktop",
  file: "tests/e2e/seo.spec.ts",
  line: 47,
  column: 5,
  titles: ["every indexable page has its own title"],
};

describe("flakyLine", () => {
  it("names the test as a failed one is named, with its first error", () => {
    expect(
      flakyLine({
        ...TEST,
        error:
          "\u001b[31mTest timeout of 30000ms exceeded.\u001b[39m\n\nCall log:",
      })
    ).toBe(
      "Passed on a retry: [webkit-desktop] tests/e2e/seo.spec.ts:47:5 › every indexable page has its own title: Test timeout of 30000ms exceeded."
    );
  });

  it("names it alone when its failure gave no error", () => {
    expect(flakyLine({ ...TEST, error: "" })).toBe(
      "Passed on a retry: [webkit-desktop] tests/e2e/seo.spec.ts:47:5 › every indexable page has its own title"
    );
  });
});

describe("flakyTests", () => {
  // Made up, in the form the jobs API serves, with the reporter's line.
  const log = (level: string) =>
    [
      "2026-12-08T21:28:39.5387175Z   1 flaky",
      `2026-12-08T21:28:39.6000000Z ##[${level}]${flakyLine({ ...TEST, error: "Timed out" })}`,
      "2026-12-08T21:28:39.7000000Z ##[warning]Node.js 20 is deprecated.",
    ].join("\n");

  it.each(["warning", "error"] as const)(
    "reads each test the reporter named as a %s",
    (level) => {
      expect(flakyTests(log(level))).toEqual([
        flakyLine({ ...TEST, error: "Timed out" }),
      ]);
    }
  );

  it("finds none in a log without one", () => {
    // Recorded 2026-12-08, from run 48163461084, cut short.
    expect(flakyTests("##[warning]Node.js 20 is deprecated.")).toEqual([]);
  });
});
