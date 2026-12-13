// npm run review-command: print the `npm run review-passed` command for a PR,
// its SHA read from the checkout rather than typed. #319's handoff carried a
// SHA written from memory, which named no commit.
import { pushedHead, Refusal, refusalExit, type Reader } from "./snapshot";

export type ReviewCommandGate = Reader & {
  out: (line: string) => void;
  err: (line: string) => void;
};

/** Returns the exit code: 0 once printed, 1 for a refusal. */
export async function reviewCommand(
  pr: number,
  gate: ReviewCommandGate
): Promise<number> {
  const pullRequest = gate.github.pullRequest(pr);
  const here = gate.git.branch();
  try {
    if (here !== pullRequest.branch) {
      throw new Refusal(
        `Refusing: run it in the checkout of #${pr}'s branch, ${pullRequest.branch}, where the reviewed commit is; this one is on ${here ?? "no branch"}.`
      );
    }
    const head = await pushedHead(pr, pullRequest, gate);
    gate.out(`npm run review-passed -- ${pr} ${head}`);
    return 0;
  } catch (error) {
    return refusalExit(error, gate.err);
  }
}
