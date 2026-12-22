/**
 * @jest-environment node
 */
import { tryBookCards } from "@/lib/try-book-cards";

const LINK = "https://example.com/orthodoxy";
const sources = {
  feedNotes: "Read Orthodoxy by G. K. Chesterton.",
  links: [{ address: LINK, words: "Orthodoxy" }],
  transcript: "",
  neverNamed: ["Redeemer"],
};

async function run(text: string) {
  const log: string[] = [];
  const code = await tryBookCards(
    text,
    sources,
    async ({ title }) => `none for ${title}`,
    (line) => log.push(line)
  );
  return { code, log };
}
const line = (author: string | null, link = LINK) =>
  JSON.stringify([{ title: "Orthodoxy", author, link }]);

describe("tryBookCards", () => {
  it("says what the guard keeps, with its cover, and what it leaves out", async () => {
    const { code, log } = await run(
      [
        line("G. K. Chesterton"),
        line("C. S. Lewis"),
        line(null, "https://example.com/"),
      ].join("\n\n")
    );
    expect(log).toEqual([
      "keeps: Orthodoxy, by G. K. Chesterton, https://example.com/orthodoxy",
      "  cover: none for Orthodoxy",
      "keeps: Orthodoxy, no author, https://example.com/orthodoxy",
      "  cover: none for Orthodoxy",
      "leaves C. S. Lewis off Orthodoxy, as neither source names them",
      "leaves out, as the Feed notes don't hold its link, https://example.com/: Orthodoxy, https://example.com/",
    ]);
    expect(code).toBe(0);
  });

  it.each([
    ["a line that isn't books", '[{"title": "Orthodoxy"}]', /^Line 1 isn't/],
    ["a line that isn't JSON", "Orthodoxy", /^Line 1 isn't/],
    ["nothing to try", "\n", /^No books to try/],
  ])("refuses %s", async (_, text, message) => {
    const { code, log } = await run(text);
    expect(code).toBe(1);
    expect(log).toEqual([expect.stringMatching(message)]);
  });
});
