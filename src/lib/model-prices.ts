// What Claude's models charge, for the eval's estimate and table
// (src/lib/writer-eval.ts) and the Episode writer's log
// (src/lib/episode-writer.ts).

// What one model used of a call.
export type Used = {
  model: string;
  inputTokens: number;
  outputTokens: number;
};

// The same, with the model that was asked: another one's work means that one
// declined (`fallbacks` in src/lib/claude.ts).
export type Spent = Used & { asked: string };

type Price = { input: number; output: number };
// Dollars for a million tokens: https://platform.claude.com/docs/en/about-claude/pricing,
// read 2026-12-22. The last three are ones a declined request can fall back to.
export const PRICES: {
  readonly [model: string]:
    (Price & { over?: { tokens: number } & Price }) | undefined;
} = {
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    over: { tokens: 100_000, input: 0.5, output: 2.5 },
  },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "claude-sonnet-5": { input: 2, output: 10 },
};

/**
 * What the calls cost, in dollars; null when one went to a model with no price
 * above, since a run that's been paid for mustn't be lost to that.
 */
export function costOf(calls: readonly Used[]): number | null {
  let cost = 0;
  for (const { model, inputTokens, outputTokens } of calls) {
    const price = PRICES[model];
    if (price === undefined) return null;
    const { input, output } =
      price.over && inputTokens > price.over.tokens ? price.over : price;
    cost += (inputTokens * input + outputTokens * output) / 1_000_000;
  }
  return cost;
}

export const dollars = (cost: number | null) =>
  cost === null ? "unknown" : `$${cost.toFixed(2)}`;
