/**
 * @jest-environment node
 */
import { reviewCommand } from "@/lib/pr-gate/review-command";
import { ghFailed } from "../../../gh-failed";
import { git, throwawayPr } from "./throwaway-pr";

// #319's handoff carried a SHA written from memory; this prints the command
// with the SHA read from the checkout, once GitHub shows the same head.
function setup() {
  const t = throwawayPr("review-command-");
  return { ...t, run: () => reviewCommand(7, t.gate) };
}

describe("review-command", () => {
  it("prints review-passed with the head checked out here and pushed", async () => {
    const t = setup();

    expect(await t.run()).toBe(0);
    expect(t.out).toEqual([`npm run review-passed -- 7 ${t.head}`]);
    expect(t.err).toEqual([]);
  });

  it("refuses outside the PR's branch, where the reviewed commit isn't checked out", async () => {
    const t = setup();
    git(t.dir, "switch", "--quiet", "main");

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      "Refusing: run it in the checkout of #7's branch, ticket, where the reviewed commit is; this one is on main.",
    ]);
    expect(t.out).toEqual([]);
  });

  it("refuses a head GitHub doesn't show yet", async () => {
    const t = setup();
    const head = t.commit("ticket.md", "a fix\n", "A fix");

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      `#7 is at ${t.head.slice(0, 7)} on GitHub, but ticket here is at ${head.slice(0, 7)}; push or pull until they match.`,
    ]);
    expect(t.out).toEqual([]);
  });

  // The script says the error (scripts/review-command.ts), as mark-ready's
  // and review-passed's do.
  it("leaves a failed read of the PR to the caller", async () => {
    const t = setup();
    // Made up: gh exiting 1 on a 502.
    const error = ghFailed({
      command: "gh pr view 7",
      status: 1,
      stderr: "HTTP 502: Bad Gateway",
    });
    jest.spyOn(t.github, "pullRequest").mockImplementation(() => {
      throw error;
    });

    await expect(t.run()).rejects.toBe(error);
    expect(t.out).toEqual([]);
    expect(t.err).toEqual([]);
  });
});
