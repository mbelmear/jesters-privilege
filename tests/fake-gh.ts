// A fake gh for a test that mocks node:child_process: a gh stub on a PATH set
// in Jest is never found, since the code spawns gh without an `env` (#164).
// Every answer is built by recorded() or madeUp(), so it says beside it
// whether gh printed it or it was made up (CODING_STANDARDS.md, TypeScript):
// #264 and #263 each took review rounds over unlabelled answers. Lint refuses
// execFileSync faked any other way in a test. For a gh that fails, the answer
// throws what ghFailed (tests/gh-failed.ts) builds, its label beside it. A
// recorded answer names the call gh printed it for, and fakeGh refuses it to
// any other: #345's first review found three answers labelled recorded that
// gh never printed for the call they answered (#338's retro).
import type { execFileSync } from "node:child_process";

type Day = `${number}-${number}-${number}`;

// Only recorded() and madeUp() can make one: a hand-written object lacks it.
declare const labelled: unique symbol;

export type GhAnswer = {
  readonly stdout: string;
  readonly source: `recorded ${Day}` | "made up";
  /** A recorded answer's call: gh's arguments, joined by spaces. */
  readonly command?: string;
  readonly [labelled]: true;
};

/**
 * What gh printed on that day for `command` (its arguments, joined by spaces,
 * as the code passes them), copied as it was, or cut short. Say where from
 * beside it.
 */
export const recorded = (on: Day, command: string, stdout: string) =>
  ({ stdout, source: `recorded ${on}`, command }) as GhAnswer;

/**
 * Made up in the shape gh, or the code's own --jq, gives: it only feeds the
 * code's logic.
 */
export const madeUp = (stdout: string) =>
  ({ stdout, source: "made up" }) as GhAnswer;

export type GhCall = {
  /** gh's arguments, joined by spaces: "issue list --state=open …". */
  readonly command: string;
  readonly args: readonly string[];
  readonly stdio: unknown;
};

/**
 * Makes the mocked execFileSync answer each gh call with `answer`, and returns
 * the calls made, in order.
 */
export function fakeGh(
  mocked: typeof execFileSync,
  answer: (args: readonly string[]) => GhAnswer
): GhCall[] {
  const calls: GhCall[] = [];
  jest.mocked(mocked).mockImplementation(((
    _file: string,
    args: readonly string[],
    options?: { stdio?: unknown }
  ) => {
    calls.push({
      command: args.join(" "),
      args: [...args],
      stdio: options?.stdio,
    });
    const given = answer(args);
    const command = args.join(" ");
    if (given.command !== undefined && given.command !== command) {
      throw new Error(
        `An answer recorded from "gh ${given.command}" was given to "gh ${command}". Record that call, or build its answer with madeUp() and say what it copies.`
      );
    }
    return given.stdout;
  }) as typeof execFileSync);
  return calls;
}
