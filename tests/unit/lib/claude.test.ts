/**
 * @jest-environment node
 */
import { claudeModel, JOBS } from "@/lib/claude";
import type { ModelJob } from "@/lib/episode-writer";
import type { Spent } from "@/lib/model-prices";
import { fakeFetch, madeUpResponse } from "../../fake-fetch";

const KEY = "sk-ant-made-up-key";
const request = {
  system: "You write Recaps.",
  prompt: "Write one.",
  schema: { type: "object", properties: {}, additionalProperties: false },
};

type Block = { type: string; text?: string; [field: string]: unknown };

// A message as the API streams it: the message without its content, each block
// opened, its text sent in two parts, and closed, then why it stopped.
const message = ({
  content = [{ type: "text", text: '{"recap":"One. Two."}' }],
  stop_reason = "end_turn",
  stop_details = null,
  usage = { input_tokens: 1, output_tokens: 1 },
}: {
  content?: Block[];
  stop_reason?: string;
  stop_details?: object | null;
  usage?: object;
} = {}) => {
  const events = [
    {
      type: "message_start",
      message: {
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: JOBS.writing.model,
        content: [],
        stop_reason: null,
        stop_details: null,
        usage,
      },
    },
    ...content.flatMap((block, index) => [
      {
        type: "content_block_start",
        index,
        content_block:
          block.type === "text"
            ? { ...block, text: "", citations: null }
            : block,
      },
      ...(block.text === undefined
        ? []
        : [block.text.slice(0, 5), block.text.slice(5)].map((text) => ({
            type: "content_block_delta",
            index,
            delta: { type: "text_delta", text },
          }))),
      { type: "content_block_stop", index },
    ]),
    {
      type: "message_delta",
      delta: { stop_reason, stop_sequence: null, stop_details },
      usage,
    },
    { type: "message_stop" },
  ];
  return madeUpResponse(
    events
      .map(
        (event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
      )
      .join(""),
    { headers: { "content-type": "text/event-stream" } }
  );
};

const ask = (job: ModelJob = "writing") =>
  claudeModel(KEY)({ ...request, job });

describe("claudeModel", () => {
  afterEach(() => jest.restoreAllMocks());

  it("asks Claude for an answer in the schema's shape, falling back to another model if it declines", async () => {
    const fetch = fakeFetch(() => message());
    expect(await ask()).toEqual({ recap: "One. Two." });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe(`Bearer ${KEY}`);
    expect(headers.get("anthropic-beta")).toBe(
      "server-side-fallback-2026-07-01"
    );
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: "claude-opus-5-6",
      stream: true,
      system: request.system,
      messages: [{ role: "user", content: request.prompt }],
      output_config: {
        format: { type: "json_schema", schema: request.schema },
      },
      fallbacks: "default",
    });
  });

  it("asks each job's own model, with room for a whole Transcript in a cleanup", async () => {
    const fetch = fakeFetch(() => message());
    await ask("cleanup");
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      model: "claude-opus-5-6",
      max_tokens: 128_000,
    });
  });

  it("asks the model an eval names with the job's own settings, and says what the call used", async () => {
    const fetch = fakeFetch(() => message());
    const spent: Spent[] = [];
    await claudeModel(KEY, {
      model: "claude-haiku-5-5",
      spent: (call) => spent.push(call),
    })({ ...request, job: "cleanup" });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      model: "claude-haiku-5-5",
      max_tokens: 128_000,
    });
    expect(spent).toEqual([
      {
        asked: "claude-haiku-5-5",
        model: "claude-haiku-5-5",
        inputTokens: 1,
        outputTokens: 1,
      },
    ]);
  });

  it("says what each model used when one declined and another answered, even if that one declines too", async () => {
    const attempt = (type: string, model: string, tokens: number) => ({
      type,
      model,
      input_tokens: tokens,
      output_tokens: tokens,
    });
    fakeFetch(() =>
      message({
        stop_reason: "refusal",
        content: [],
        usage: {
          input_tokens: 7,
          output_tokens: 7,
          iterations: [
            attempt("message", JOBS.writing.model, 5),
            attempt("fallback_message", "claude-opus-4-8", 7),
          ],
        },
      })
    );
    const spent: Spent[] = [];
    await expect(
      claudeModel(KEY, { spent: (call) => spent.push(call) })({
        ...request,
        job: "writing",
      })
    ).rejects.toThrow("Claude declined");
    const asked = JOBS.writing.model;
    expect(spent).toEqual([
      { asked, model: asked, inputTokens: 5, outputTokens: 5 },
      { asked, model: "claude-opus-4-8", inputTokens: 7, outputTokens: 7 },
    ]);
  });

  it("reads past the thinking and the mark a fallback leaves", async () => {
    fakeFetch(() =>
      message({
        content: [
          {
            type: "fallback",
            from: { model: JOBS.writing.model },
            to: { model: "claude-opus-4-8" },
          },
          { type: "thinking", thinking: "", signature: "s" },
          { type: "text", text: '{"recap":"Three."}' },
        ],
      })
    );
    expect(await ask()).toEqual({ recap: "Three." });
  });

  it.each([
    [
      "declines, naming the policy area",
      {
        stop_reason: "refusal",
        stop_details: { category: "bio" },
        content: [],
      },
      "Claude declined to answer (bio)",
    ],
    [
      "declines without saying why",
      { stop_reason: "refusal", content: [] },
      "Claude declined to answer (no category given)",
    ],
    [
      "runs out of room",
      { stop_reason: "max_tokens" },
      "Claude stopped before finishing its answer (max_tokens)",
    ],
    [
      "answers something that isn't JSON",
      { content: [{ type: "text", text: "Here you go" }] },
      "Claude's answer isn't JSON",
    ],
  ])("throws when Claude %s", async (_, overrides, problem) => {
    fakeFetch(() => message(overrides));
    await expect(ask()).rejects.toThrow(problem);
  });

  it("throws the API's own reason, without the key, when it refuses the request", async () => {
    fakeFetch(() =>
      madeUpResponse(
        {
          type: "error",
          error: {
            type: "invalid_request_error",
            message: "You have reached your specified API usage limits.",
          },
        },
        { status: 400 }
      )
    );
    const error = await ask().catch((e: unknown) => e);
    expect(String(error)).toContain("reached your specified API usage limits");
    expect(String(error)).not.toContain(KEY);
  });
});
