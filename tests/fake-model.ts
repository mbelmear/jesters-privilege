// A fake Claude for a test of the Episode writer. Every answer is built by
// madeUp(), so it says beside it that Claude never gave it
// (CODING_STANDARDS.md, A fake of an outside service): #377's two full reviews
// each found answers with no label. tests/fake-gh.ts and tests/fake-fetch.ts do
// the same for gh and HTTP. No answer of Claude's has been recorded; the first
// one to be needs a recorded() here, as those have.
import type {
  EpisodeModel,
  ModelJob,
  ModelRequest,
} from "@/lib/episode-writer";

// Only madeUp() can make one: a hand-written object lacks it.
declare const labelled: unique symbol;

export type ModelAnswer = {
  readonly answer: unknown;
  readonly [labelled]: true;
};

/** Made up in the shape the writer asks for, or an Error, which is thrown. */
export const madeUp = (answer: unknown) => ({ answer }) as ModelAnswer;

/**
 * A model that answers each job's calls in turn, repeating that job's last
 * answer, and the requests it was sent, in order.
 */
export function fakeModel(answers: Record<ModelJob, readonly ModelAnswer[]>): {
  model: EpisodeModel;
  asked: ModelRequest[];
} {
  const asked: ModelRequest[] = [];
  const left = { writing: [...answers.writing], cleanup: [...answers.cleanup] };
  const model: EpisodeModel = async (request) => {
    asked.push(request);
    const queue = left[request.job];
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (!next) throw new Error(`The test gives no answer for ${request.job}`);
    if (next.answer instanceof Error) throw next.answer;
    return next.answer;
  };
  return { model, asked };
}
