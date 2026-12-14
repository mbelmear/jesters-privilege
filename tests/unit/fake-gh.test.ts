import { execFileSync } from "node:child_process";
import { fakeGh, madeUp, recorded } from "../fake-gh";

// fakeGh holds a recorded answer to the call it was recorded from (#338's
// retro): #345's first review found three answers labelled recorded that gh
// never printed for the call they answered.
jest.mock("node:child_process", () => ({ execFileSync: jest.fn() }));

const gh = (...args: string[]) => execFileSync("gh", args);

describe("fakeGh", () => {
  it("returns a recorded answer to the call it was recorded from", () => {
    fakeGh(execFileSync, () =>
      recorded("2026-12-14", "pr view 7 --json=state", "OPEN\n")
    );

    expect(String(gh("pr", "view", "7", "--json=state"))).toBe("OPEN\n");
  });

  it("refuses a recorded answer to any other call, naming both", () => {
    fakeGh(execFileSync, () =>
      recorded("2026-12-14", "pr view 7 --json=state", "OPEN\n")
    );

    expect(() => gh("pr", "view", "8", "--json=state")).toThrow(
      'An answer recorded from "gh pr view 7 --json=state" was given to "gh pr view 8 --json=state". Record that call, or build its answer with madeUp() and say what it copies.'
    );
  });

  it("returns a made-up answer to any call", () => {
    fakeGh(execFileSync, () => madeUp("CLOSED\n"));

    expect(String(gh("pr", "view", "8", "--json=state"))).toBe("CLOSED\n");
  });
});
