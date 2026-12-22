/**
 * @jest-environment node
 */
import type { FoundPassage, LookUpPassage } from "@/lib/passage";
import { tryMarginNotes } from "@/lib/try-margin-notes";

const vtt = [
  "WEBVTT",
  "",
  "00:00.500 --> 00:04.500",
  "Turn with me to Ephesians 2:8, because",
  "",
  "00:04.500 --> 00:09.000",
  "nobody reads Jude.",
  "",
].join("\n");

// Made up in the shape esvLookup (src/worker/adapters.ts) returns; the words
// are invented (ADR 0006).
const EPHESIANS: FoundPassage = {
  reference: "Ephesians 2:8",
  html: "<p>Unprinted words of the made-up passage. (ESV)</p>",
  first: { chapter: 2, verse: 8 },
  last: { chapter: 2, verse: 8 },
};
const lookUp: LookUpPassage = async (reference) =>
  reference === "Ephesians 2:8" ? EPHESIANS : null;

// The Feed notes of the Episode the Transcript is of, as the guard reads them.
const names = {
  feedNotes: "Dan reads Calvin's Institutes.",
  links: ["https://example.com/institutes"],
  neverNamed: ["Redeemer"],
};

async function run(text: string, esv: LookUpPassage | null = lookUp) {
  const log: string[] = [];
  const code = await tryMarginNotes(vtt, text, esv, names, (line) =>
    log.push(line)
  );
  return { code, log };
}

describe("tryMarginNotes", () => {
  it("says which notes the guard keeps and which it leaves out, and why, with each cue's words and no passage's", async () => {
    const answered = JSON.stringify([
      { at: 0.5, reference: "Ephesians 2:8" },
      { at: 4.5, reference: "Jude 3" },
    ]);
    const saved = JSON.stringify([
      { kind: "scripture", startSeconds: 4.5, reference: "Ephesians 2:8" },
    ]);
    const { code, log } = await run(`${answered}\n\n${saved}\n`);
    expect({ code, log }).toEqual({
      code: 0,
      log: [
        "keeps: 0:00 Ephesians 2:8 | Turn with me to Ephesians 2:8, because",
        "leaves out, as the ESV has no such passage: 0:04 Jude 3 | nobody reads Jude.",
        "keeps: 0:04 Ephesians 2:8 | nobody reads Jude.",
      ],
    });
    expect(log.join("\n")).not.toContain("Unprinted");
  });

  it("says which book and person notes the guard keeps and which it leaves out, asking no ESV", async () => {
    const answered = JSON.stringify([
      {
        at: 0.5,
        kind: "book",
        name: "Institutes",
        link: "https://example.com/institutes",
      },
      { at: 4.5, kind: "person", name: "Jude", link: null },
      { at: 4.5, kind: "person", name: "Van Til", link: null },
    ]);
    const saved = JSON.stringify([
      { kind: "person", startSeconds: 0.5, name: "Calvin" },
      {
        kind: "person",
        startSeconds: 0.5,
        name: "Calvin",
        url: "https://example.com/calvin",
      },
    ]);
    const { code, log } = await run(`${answered}\n${saved}`, null);
    expect({ code, log }).toEqual({
      code: 0,
      log: [
        "keeps: 0:00 book Institutes, https://example.com/institutes | Turn with me to Ephesians 2:8, because",
        "keeps: 0:04 person Jude | nobody reads Jude.",
        "leaves out, as neither the Feed notes nor the Transcript near it name Van Til: 0:04 person Van Til | nobody reads Jude.",
        "keeps: 0:00 person Calvin | Turn with me to Ephesians 2:8, because",
        "leaves out, as the Feed notes don't hold its link, https://example.com/calvin: 0:00 person Calvin | Turn with me to Ephesians 2:8, because",
      ],
    });
  });

  it("says only whether each is said aloud near its cue without ESV_API_KEY", async () => {
    const { code, log } = await run(
      JSON.stringify([
        { at: 0.5, reference: "Ephesians 2:8" },
        { at: 4.5, reference: "Jude 3" },
        { at: 9, reference: "Ephesians 2:8" },
      ]),
      null
    );
    expect({ code, log }).toEqual({
      code: 0,
      log: [
        "ESV_API_KEY isn't set, so the ESV isn't asked: this says only whether each reference is said aloud near its cue, as written",
        "said: 0:00 Ephesians 2:8 | Turn with me to Ephesians 2:8, because",
        "not said: 0:04 Jude 3 | nobody reads Jude.",
        "said: 0:09 Ephesians 2:8 | (no cue)",
      ],
    });
  });

  it.each([
    [
      "a line that isn't notes",
      '[{"at": "0.5"}]',
      'Line 1 isn\'t Margin notes: write [{"at": 83.46, "reference": "Ephesians 2:8-9"}, ...] or [{"at": 83.46, "kind": "person", "name": "Van Til", "link": null}, ...]',
    ],
    [
      "a line that isn't JSON",
      "Ephesians 2:8",
      'Line 1 isn\'t Margin notes: write [{"at": 83.46, "reference": "Ephesians 2:8-9"}, ...] or [{"at": 83.46, "kind": "person", "name": "Van Til", "link": null}, ...]',
    ],
    [
      "nothing",
      "\n",
      "No Margin notes to try: put a list of them on each line",
    ],
  ])("fails on %s", async (_, text, line) => {
    expect(await run(text)).toEqual({ code: 1, log: [line] });
  });

  it("fails when the ESV API can't answer", async () => {
    const down: LookUpPassage = () =>
      // Made up.
      Promise.reject(new Error("The ESV API answered 503"));
    expect(
      await run(JSON.stringify([{ at: 0.5, reference: "Ephesians 2:8" }]), down)
    ).toEqual({
      code: 1,
      log: ["The ESV API couldn't check them: The ESV API answered 503"],
    });
  });
});
