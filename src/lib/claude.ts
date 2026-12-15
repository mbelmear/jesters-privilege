// Claude as the Episode writer's model (src/lib/episode-writer.ts), through
// Anthropic's API. Every call costs money: only scripts/episode-writer.ts
// makes one, outside pull requests, with ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";
import type { EpisodeModel } from "./episode-writer";

// The model that writes every piece; change it here alone.
export const MODEL = "claude-opus-5-5";

// Room for the thinking as well as the answer.
const MAX_TOKENS = 16_000;

export function claudeModel(apiKey: string): EpisodeModel {
  const client = new Anthropic({ apiKey });
  return async ({ system, prompt, schema }) => {
    const { content, stop_reason, stop_details } =
      await client.beta.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system,
        messages: [{ role: "user", content: prompt }],
        output_config: {
          effort: "high",
          format: { type: "json_schema", schema },
        },
        // When the model's safety check declines a request, the API asks the
        // model Anthropic recommends in its place.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    if (stop_reason === "refusal") {
      throw new Error(
        `Claude declined to answer (${stop_details?.category ?? "no category given"})`
      );
    }
    if (stop_reason !== "end_turn") {
      throw new Error(
        `Claude stopped before finishing its answer (${stop_reason})`
      );
    }
    const text = content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("");
    try {
      const answer: unknown = JSON.parse(text);
      return answer;
    } catch {
      throw new Error("Claude's answer isn't JSON");
    }
  };
}
