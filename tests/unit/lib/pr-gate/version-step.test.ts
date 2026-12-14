import { stagedVersionProblem } from "@/lib/pr-gate/version-step";

// The pre-commit hook's half of the version rule (scripts/version-step.ts):
// a commit may leave the version where the branch began, since the bump can
// come in any commit, but never past one step. #353's fix round ran
// npm version a second time, and only reading the diff caught 1.1.7.
describe("a staged version against the versions a branch counts from", () => {
  it.each(["1.0.0", "1.0.1", "1.1.0", "2.0.0"])(
    "lets %s through from 1.0.0",
    (staged) => {
      expect(
        stagedVersionProblem({ began: "1.0.0", main: "1.0.0" }, staged)
      ).toBeUndefined();
    }
  );

  it.each([
    ["1.0.2", "more than one step"],
    ["1.1.1", "more than one step"],
    ["0.9.9", "a step down"],
    ["1.1", "no version x.y.z"],
  ])("refuses %s, as %s, with the command to set one", (staged, found) => {
    expect(
      stagedVersionProblem({ began: "1.0.0", main: "1.0.0" }, staged)
    ).toBe(
      `found ${found} from 1.0.0, where this branch began, to ${staged}; run npm version <1.0.1|1.1.0|2.0.0> --no-git-tag-version`
    );
  });

  it("lets main's version through when main moved two steps, as a merge resolved to main's does", () => {
    const starts = { began: "1.0.0", main: "1.0.2" };
    expect(stagedVersionProblem(starts, "1.0.2")).toBeUndefined();
    expect(stagedVersionProblem(starts, "1.0.3")).toBeUndefined();
    expect(stagedVersionProblem(starts, "1.0.4")).toContain(
      "found more than one step from 1.0.0"
    );
  });

  it("throws on a version to count from that isn't x.y.z", () => {
    expect(() =>
      stagedVersionProblem({ began: "1.0", main: "1.0.0" }, "1.0.1")
    ).toThrow("the branch's starting version 1.0 isn't x.y.z");
  });
});
