/**
 * @jest-environment node
 */
import { claudeModel, MODEL } from "@/lib/claude";
import { fakeFetch, madeUpResponse } from "../../fake-fetch";

const KEY = "sk-ant-made-up-key";
const request = {
  system: "You write Recaps.",
  prompt: "Write one.",
  schema: { type: "object", properties: {}, additionalProperties: false },
};

const message = (overrides: object = {}) =>
  madeUpResponse({
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: MODEL,
    content: [{ type: "text", text: '{"recap":"One. Two."}' }],
    stop_reason: "end_turn",
    stop_details: null,
    usage: { input_tokens: 1, output_tokens: 1 },
    ...overrides,
  });

const ask = () => claudeModel(KEY)(request);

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
      model: "claude-opus-5-5",
      system: request.system,
      messages: [{ role: "user", content: request.prompt }],
      output_config: {
        format: { type: "json_schema", schema: request.schema },
      },
      fallbacks: "default",
    });
  });

  it("reads past the thinking and the mark a fallback leaves", async () => {
    fakeFetch(() =>
      message({
        content: [
          {
            type: "fallback",
            from: { model: MODEL },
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
