// Claude as the Episode writer's model (src/lib/episode-writer.ts), through
// Anthropic's API. Every call costs money: only scripts/episode-writer.ts,
// outside pull requests, and the eval someone runs by hand
// (scripts/writer-eval.ts) make one, with ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";
import type { EpisodeModel, ModelJob } from "./episode-writer";

// The model for each job; change it here alone. maxTokens is room for the
// thinking as well as the answer: a cleanup answers with the whole Transcript,
// so it gets the most Sonnet 5.5 gives (Anthropic's models page, 2026-12-18).
// scripts/anthropic-key-wizard.sh searches this file for the models' names, so
// each stays written out beside its job.
export const JOBS = {
  cleanup: { model: "claude-sonnet-5-5", effort: "medium", maxTokens: 128_000 },
  writing: { model: "claude-opus-5-5", effort: "high", maxTokens: 16_000 },
} as const satisfies {
  [J in ModelJob]: {
    model: string;
    effort: "medium" | "high";
    maxTokens: number;
  };
};

// What one model used of a call.
export type Spent = {
  model: string;
  inputTokens: number;
  outputTokens: number;
};

// The eval (src/lib/writer-eval.ts) asks one `model` for every job, with that
// job's settings, and hears what each call `spent`, a declined one's too.
export function claudeModel(
  apiKey: string,
  { model: only, spent }: { model?: string; spent?: (call: Spent) => void } = {}
): EpisodeModel {
  const client = new Anthropic({ apiKey });
  return async ({ job, system, prompt, schema }) => {
    const { effort, maxTokens } = JOBS[job];
    const model = only ?? JOBS[job].model;
    // Streamed, since a cleanup's answer takes longer than one request may.
    const { content, stop_reason, stop_details, usage } =
      await client.beta.messages
        .stream({
          model,
          max_tokens: maxTokens,
          system,
          messages: [{ role: "user", content: prompt }],
          output_config: {
            effort,
            format: { type: "json_schema", schema },
          },
          // When the model's safety check declines a request, the API asks the
          // model Anthropic recommends in its place.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        })
        .finalMessage();
    // A request that fell back to another model has an entry for each.
    const attempts = (usage.iterations ?? []).filter(
      (entry) => entry.type === "message" || entry.type === "fallback_message"
    );
    for (const attempt of attempts.length > 0
      ? attempts
      : [{ ...usage, model }]) {
      spent?.({
        model: attempt.model ?? model,
        inputTokens: attempt.input_tokens,
        outputTokens: attempt.output_tokens,
      });
    }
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
