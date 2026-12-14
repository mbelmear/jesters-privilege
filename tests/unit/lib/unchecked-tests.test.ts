import { UNCHECKED, uncheckedLines } from "@/lib/unchecked-tests";

const TEST = {
  project: "webkit-phone",
  file: "tests/e2e/shell.spec.ts",
  line: 158,
  column: 7,
  titles: ["Mobile menu", "appears at once under reduced motion"],
};
const NOTE = {
  type: UNCHECKED,
  description: "The panel moved only across frame gaps of 205, 190, 182 ms.",
};

describe("uncheckedLines", () => {
  it("names a passed test that checked nothing, with its note", () => {
    expect(
      uncheckedLines(TEST, { status: "passed", annotations: [NOTE] })
    ).toEqual([
      "Passed unchecked: [webkit-phone] tests/e2e/shell.spec.ts:158:7 › Mobile menu › appears at once under reduced motion: The panel moved only across frame gaps of 205, 190, 182 ms.",
    ]);
  });

  it("names the test alone when its note has no description", () => {
    expect(
      uncheckedLines(TEST, {
        status: "passed",
        annotations: [{ type: UNCHECKED }],
      })
    ).toEqual([
      "Passed unchecked: [webkit-phone] tests/e2e/shell.spec.ts:158:7 › Mobile menu › appears at once under reduced motion",
    ]);
  });

  it("names nothing for a test with no such note", () => {
    expect(
      uncheckedLines(TEST, {
        status: "passed",
        annotations: [{ type: "skip", description: "Phones only" }],
      })
    ).toEqual([]);
  });

  it("names nothing for an attempt that failed, which says so itself", () => {
    expect(
      uncheckedLines(TEST, { status: "failed", annotations: [NOTE] })
    ).toEqual([]);
  });
});
