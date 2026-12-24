import { costOf } from "@/lib/model-prices";

const HAIKU = "claude-haiku-5-5";

describe("costOf", () => {
  // Worked by hand from Anthropic's prices of 2026-12-22.
  it("prices Haiku by the length of its prompt", () => {
    const call = { model: HAIKU, outputTokens: 1_000_000 };
    expect(costOf([{ ...call, inputTokens: 100_000 }])).toBeCloseTo(0.51);
    expect(costOf([{ ...call, inputTokens: 200_000 }])).toBeCloseTo(2.6);
  });

  it("prices an answer from a model it falls back to, and guesses at no other's", () => {
    const call = { inputTokens: 1_000_000, outputTokens: 0 };
    expect(costOf([{ ...call, model: "claude-opus-4-8" }])).toBeCloseTo(5);
    expect(costOf([{ ...call, model: "claude-9" }])).toBeNull();
  });
});
