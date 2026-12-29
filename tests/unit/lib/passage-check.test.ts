/**
 * @jest-environment node
 */
import type { Fetch } from "@/lib/download";
import { runPassageCheck } from "@/lib/passage-check";
import { madeUpResponse } from "../../fake-fetch";

const ADDRESS =
  "https://jestersprivilegepodcast.com/api/passage?reference=1+Chronicles+1%3A24";
const TEXT = "Words of the passage.";

// The endpoint's answers as src/lib/passage.ts writes them, and ones it
// shouldn't give: all made up.
const reply = (status: number, body: unknown) =>
  madeUpResponse(body, { status }).response();

async function check(answer: () => ReturnType<typeof reply>) {
  const lines: string[] = [];
  const asked: string[] = [];
  const fetch: Fetch = async (url) => {
    asked.push(url);
    return answer();
  };
  const code = await runPassageCheck({
    fetch,
    siteUrl: "https://jestersprivilegepodcast.com",
    log: (line) => lines.push(line),
  });
  return { code, lines, asked };
}

const failure = (problem: string) =>
  `::error::Passage check failed: ${ADDRESS} ${problem}`;

describe("runPassageCheck", () => {
  it("passes when the live endpoint gives the passage, printing none of it", async () => {
    const { code, lines, asked } = await check(() =>
      reply(200, {
        ok: true,
        reference: "1 Chronicles 1:24",
        html: TEXT,
        url: "",
      })
    );

    expect(asked).toEqual([ADDRESS]);
    expect(code).toBe(0);
    expect(lines).toEqual([
      "::notice::The Passage endpoint is answering: it gave 1 Chronicles 1:24",
    ]);
  });

  it.each([
    [502, "unavailable"],
    [503, "no-key"],
    [404, "not-found"],
    [400, "invalid"],
  ])("fails on a %s, naming its error", async (status, error) => {
    expect(
      await check(() => reply(status, { ok: false, error }))
    ).toMatchObject({
      code: 1,
      lines: [failure(`answered ${status} "${error}"`)],
    });
  });

  it("fails on an answer with no passage in it, printing none of the answer", async () => {
    for (const body of [
      `<p>${TEXT}</p>`,
      { ok: true, reference: "John 3:16", html: TEXT },
      { ok: true, reference: "1 Chronicles 1:24", html: "" },
      { reference: "1 Chronicles 1:24", html: TEXT },
      null,
    ]) {
      expect(await check(() => reply(200, body))).toMatchObject({
        code: 1,
        lines: [failure("answered 200 without the passage")],
      });
    }
  });

  it("fails when the site can't be reached", async () => {
    expect(
      await check(() => {
        // Made up: passed through as it comes.
        throw new Error("timed out");
      })
    ).toMatchObject({
      code: 1,
      lines: [failure("couldn't be reached: timed out")],
    });
  });
});
