import type { Fetch } from "@/lib/download";
import { runPassageCheck } from "@/lib/passage-check";

const ADDRESS =
  "https://jestersprivilegepodcast.com/api/passage?reference=Ephesians+2%3A8";
const TEXT = "Words of the passage.";

// The endpoint's own answers, as src/lib/passage.ts writes them.
const reply = (status: number, body: unknown) => ({
  ok: status === 200,
  status,
  statusText: "",
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
});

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
      reply(200, { ok: true, reference: "Ephesians 2:8", html: TEXT, url: "" })
    );

    expect(asked).toEqual([ADDRESS]);
    expect(code).toBe(0);
    expect(lines).toEqual([
      "::notice::The Passage endpoint is answering: it gave Ephesians 2:8",
    ]);
  });

  it.each([
    [502, "unavailable"],
    [503, "no-key"],
    [404, "not-found"],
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
      { ok: true, reference: "Ephesians 2:8", html: "" },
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
        throw new Error("timed out");
      })
    ).toMatchObject({
      code: 1,
      lines: [failure("couldn't be reached: timed out")],
    });
  });
});
