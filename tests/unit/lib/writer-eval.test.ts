/**
 * @jest-environment node
 */
import { content } from "@/content";
import { droppedLinks } from "@/content/dropped-links";
import type { ModelRequest } from "@/lib/episode-writer";
import { isWhatWasAsked, parseReference } from "@/lib/passage";
import {
  JUDGE,
  runWriterEval,
  siteLookup,
  type EvalEpisode,
  type WriterEvalIO,
} from "@/lib/writer-eval";
import { fakeFetch, madeUpResponse } from "../../fake-fetch";
import { madeUp, type ModelAnswer } from "../../fake-model";

const HAIKU = "claude-haiku-5-5";
const OPUS = "claude-opus-5-5";

const vtt = (...cues: string[]) =>
  [
    "WEBVTT",
    ...cues.map(
      (text, i) =>
        `00:00:${String(i * 4).padStart(2, "0")}.000 --> 00:00:${String(i * 4 + 3).padStart(2, "0")}.000\n${text}`
    ),
  ].join("\n\n") + "\n";

const RAW = [
  "um so we were reading Vantille you know",
  "and like Elijah mocks the prophets of Baal on the mountain with Dan",
  "and then uh we all laughed about it for a long time together",
  "and that was the end of it as far as anyone could tell us",
];
const RIGHT = [RAW[0].replace("Vantille", "Van Til"), ...RAW.slice(1)];

const episode: EvalEpisode = {
  guid: "ep-1",
  label: "Episode 1",
  type: "full",
  durationSeconds: 1800,
  title: "Mockery and the Prophets",
  publishedAt: new Date("2026-11-20T12:00:00Z"),
  transcriptUrl: null,
  feedNotesHtml: "Elijah mocks the prophets of Baal.",
  raw: vtt(...RAW),
  corrected: vtt(...RIGHT),
  misheard: [{ at: 0, right: ["Van Til"] }],
  allusions: [],
  kingsWord: null,
};

const cues = (texts: readonly string[]) => ({
  cues: texts.map((text, i) => ({ at: i * 4, text })),
});
const WRITING = {
  recap: "Elijah mocks the prophets of Baal. Dan takes notes.",
  jesters: ["Dan"],
  others: ["Elijah"],
  showNotes: ["Elijah heckles.", "Nobody ducks."],
  chapters: RAW.map((_, i) => ({ at: i * 4, title: `The laugh ${i}` })),
  marginNotes: [{ at: 4, reference: "Hezekiah 4:1" }],
  namedNotes: [
    { at: 0, kind: "person", name: "Van Til", link: null },
    { at: 0, kind: "person", name: "Bavinck", link: null },
  ],
  books: [],
};

const copy = {
  voiceGuide: content.voiceGuide,
  jesters: content.jesters.map(({ name }) => name),
  neverNamed: ["Redeemer"],
  droppedLinks,
  names: ["Stańczyk", "Van Til"],
  lexicon: [],
};

// An eval where every model answers as given; all of it is made up. An Error
// is thrown.
function evalOf({
  cleanup = madeUp(cues(RIGHT)),
  writing = madeUp(WRITING),
  findings = madeUp({ findings: [] }),
  confirmed = true,
  key = true,
  keyboard = true,
  fallback,
}: {
  cleanup?: ModelAnswer;
  writing?: ModelAnswer;
  findings?: ModelAnswer;
  confirmed?: boolean;
  // Whether one is typed.
  key?: boolean;
  keyboard?: boolean;
  // Answers the writing in the place of the model asked, as fallbacks do.
  fallback?: string;
} = {}) {
  const log: string[] = [];
  const files: Record<string, string> = {};
  const asked: { model: string; request: ModelRequest }[] = [];
  const questions: string[] = [];
  const io: WriterEvalIO = {
    connect: keyboard
      ? async () =>
          key
            ? (model, spent) => async (request) => {
                asked.push({ model, request });
                const tokens = {
                  inputTokens: 1_000_000,
                  outputTokens: 100_000,
                };
                spent({ asked: model, model, ...tokens });
                if (fallback && request.job === "writing") {
                  spent({ asked: model, model: fallback, ...tokens });
                }
                const { answer } =
                  model === JUDGE && request.system.includes("You check")
                    ? findings
                    : request.job === "cleanup"
                      ? cleanup
                      : writing;
                if (answer instanceof Error) throw answer;
                return answer;
              }
            : null
      : null,
    lookUpPassage: async () => null,
    confirm: async (question) => {
      questions.push(question);
      return confirmed;
    },
    save: async (path, text) => {
      files[path] = text;
    },
    log: (line) => log.push(line),
    now: new Date("2026-12-22T12:00:00Z"),
  };
  return { io, log, files, asked, questions };
}

describe("runWriterEval", () => {
  it("prints its estimated cost and asks nothing of Claude until that's confirmed", async () => {
    const { io, log, files, asked, questions } = evalOf({ confirmed: false });
    expect(await runWriterEval([HAIKU, OPUS], [episode], io, copy)).toBe(1);
    expect(log.join("\n")).toMatch(/claude-haiku-5-5: about \$\d+\.\d\d/);
    expect(log.join("\n")).toMatch(/claude-opus-5-5: about \$\d+\.\d\d/);
    expect(questions).toEqual([expect.stringMatching(/about \$\d+\.\d\d/)]);
    expect(asked).toEqual([]);
    expect(files).toEqual({});
  });

  it("runs nothing when no key is typed", async () => {
    const { io, log, asked, files } = evalOf({ key: false });
    expect(await runWriterEval([OPUS], [episode], io, copy)).toBe(1);
    expect(log.at(-1)).toMatch(/No key was typed/);
    expect(asked).toEqual([]);
    expect(files).toEqual({});
  });

  it("gives the estimate with no keyboard, and says where to go on", async () => {
    const { io, log, questions } = evalOf({ keyboard: false });
    expect(await runWriterEval([OPUS], [episode], io, copy)).toBe(1);
    expect(log.join("\n")).toMatch(/In all, about \$\d+\.\d\d/);
    expect(log.at(-1)).toMatch(/your own terminal/);
    expect(questions).toEqual([]);
  });

  it("refuses a model it has no price for", async () => {
    const { io, log, questions } = evalOf();
    expect(await runWriterEval(["claude-9"], [episode], io, copy)).toBe(1);
    expect(log).toEqual([expect.stringContaining("claude-9")]);
    expect(questions).toEqual([]);
  });

  it("asks each model for both jobs, writing from the corrected Transcript whatever its cleanup gave", async () => {
    const { io, asked } = evalOf({ cleanup: madeUp(new Error("overloaded")) });
    expect(await runWriterEval([HAIKU, OPUS], [episode], io, copy)).toBe(0);
    for (const model of [HAIKU, OPUS]) {
      const requests = asked.filter((a) => a.model === model);
      expect(requests.map(({ request }) => request.job).sort()).toEqual([
        "cleanup",
        "writing",
      ]);
      const prompt = (job: string) =>
        requests.find(({ request }) => request.job === job)?.request.prompt;
      expect(prompt("cleanup")).toContain("Vantille");
      expect(prompt("writing")).toContain("Van Til");
      expect(prompt("writing")).not.toContain("Vantille");
    }
  });

  it("scores a good cleanup, and a good page's text", async () => {
    const { io, files } = evalOf();
    await runWriterEval([OPUS], [episode], io, copy);
    const [, cleanup, writing] = tables(files["results.md"]);
    expect(cleanup).toEqual({
      Model: OPUS,
      "Passed its guard": "1 of 1",
      "Misheard fixed": "1 of 1",
      "Words changed": "2 of 48",
      "Um and uh kept": "2 of 2",
      "Like and you know kept": "2 of 2",
      "Cues to read": "0",
      "Names not said": "0",
      Cost: "$6.00",
    });
    expect(writing).toEqual({
      Model: OPUS,
      "Pieces kept": "5 of 5",
      "Notes and cards left out": "2",
      "Allusions found": "0 of 0",
      "King's Word named": "0 of 0",
      "Show notes words": "4",
      "Show notes paragraphs": "2",
      "American spellings": "0",
      "Judge's findings": "0",
      Cost: "$6.00",
    });
  });

  // The passage is made up: no ESV text is in the repo (ADR 0006).
  it("counts the allusions found, the King's Word named, and American spellings", async () => {
    const { io, files } = evalOf({
      writing: madeUp({
        ...WRITING,
        showNotes: [
          "Dan honors Elijah.",
          "He closes with 1 Kings 18:27, as you'd hope.",
        ],
        marginNotes: [{ at: 4, reference: "1 Kings 18:27" }],
      }),
    });
    const lookUpPassage = async () => ({
      reference: "1 Kings 18:27",
      html: "<p>A fable of robbers in a grave.</p>",
      first: { chapter: 18, verse: 27 },
      last: { chapter: 18, verse: 27 },
    });
    const alluding: EvalEpisode = {
      ...episode,
      allusions: [
        { at: 4, passage: "1 Kings 18:26-28" },
        { at: 4, passage: "1 Kings 19:27" },
      ],
      kingsWord: "1 Kings 18",
    };
    const spoken = vtt(
      RIGHT[0],
      "like robbers in a grave, that fable",
      ...RAW.slice(2)
    );
    await runWriterEval(
      [OPUS],
      [
        { ...alluding, corrected: spoken },
        {
          ...alluding,
          guid: "ep-2",
          label: "Episode 2",
          corrected: spoken,
          kingsWord: "2 Peter 3",
        },
      ],
      { ...io, lookUpPassage },
      copy
    );
    expect(tables(files["results.md"])[2]).toMatchObject({
      "Allusions found": "2 of 4",
      "King's Word named": "1 of 2",
      "Show notes paragraphs": "2, 2",
      "American spellings": "2",
    });
    const page = files[`${OPUS}/episode-2.md`];
    expect(page).toContain("Not noted: 1 Kings 19:27 at 0:04");
    expect(page).toContain(
      "The Show notes don't name the King's Word: 2 Peter 3"
    );
    expect(page).toContain("American spelling: honors (honours)");
  });

  it("only writes an Episode nobody corrected by hand, and leaves it out of the cleanup's scores", async () => {
    const { io, files, asked } = evalOf();
    const drive: EvalEpisode = {
      ...episode,
      guid: "ep-2",
      label: "Drive Time",
      type: "bonus",
      durationSeconds: 300,
      misheard: null,
    };
    await runWriterEval([OPUS], [episode, drive], io, copy);
    const jobs = asked
      .filter(({ model }) => model === OPUS)
      .map(({ request }) => request.job);
    expect(jobs.sort()).toEqual(["cleanup", "writing", "writing"]);
    expect(tables(files["results.md"])[1]).toMatchObject({
      "Passed its guard": "1 of 1",
    });
    // Two paragraphs, which a short Bonus Episode may not have.
    expect(tables(files["results.md"])[2]).toMatchObject({
      "Pieces kept": "9 of 10",
      "Show notes words": "4, failed",
    });
    expect(files[`${OPUS}/drive-time.md`]).not.toContain("cleaned Transcript");
  });

  it("shows a cleanup that drops every filler, adds a sentence, and spells a name nobody said", async () => {
    const { io, files } = evalOf({
      cleanup: madeUp(
        cues([
          "So we were reading Vantille",
          "and Elijah mocks the prophets of Baal on the mountain with Dan",
          `${RAW[2]}, as Stańczyk would have wanted us to`,
          RAW[3],
        ])
      ),
    });
    await runWriterEval([OPUS], [episode], io, copy);
    expect(tables(files["results.md"])[1]).toMatchObject({
      "Passed its guard": "0 of 1",
      "Misheard fixed": "0 of 1",
      "Um and uh kept": "1 of 2",
      "Like and you know kept": "0 of 2",
      "Cues to read": "1",
      "Names not said": "1",
    });
    const page = files[`${OPUS}/episode-1.md`];
    expect(page).toContain("more than 10%");
    expect(page).toContain("Missed: Van Til at 0 seconds");
    expect(page).toContain("as Stańczyk would have wanted us to");
  });

  it("counts names and terms nobody said, as whole words", async () => {
    const said = vtt("um we watched Platoon you know", ...RAW.slice(1));
    const heard = {
      ...episode,
      raw: said,
      corrected: said,
      misheard: [],
    };
    const known = {
      ...copy,
      names: ["Plato", "Van Til"],
      lexicon: [
        {
          term: "amillennialism",
          forms: ["amill"],
          mishearings: [],
          definition: "A view.",
        },
      ],
    };
    const unsaid = async (first: string) => {
      const { io, files } = evalOf({
        cleanup: madeUp(cues([first, ...RAW.slice(1)])),
      });
      await runWriterEval([OPUS], [heard], io, known);
      return tables(files["results.md"])[1]?.["Names not said"];
    };
    expect(await unsaid("um we watched Platoon you know")).toBe("0");
    expect(await unsaid("um we watched Plato you know")).toBe("1");
    expect(await unsaid("um we watched Amillennialism you know")).toBe("1");
  });

  it("counts a cleanup Claude never gave as a failure, not as a perfect one", async () => {
    const { io, files } = evalOf({ cleanup: madeUp(new Error("overloaded")) });
    await runWriterEval([OPUS], [episode], io, copy);
    expect(tables(files["results.md"])[1]).toMatchObject({
      "Passed its guard": "0 of 1",
      "Misheard fixed": "0 of 1",
      "Um and uh kept": "0 of 2",
    });
    expect(files[`${OPUS}/episode-1.md`]).toContain("overloaded");
  });

  it("gives a Jester each piece to read, with the words each Chapter opens on", async () => {
    const { io, files } = evalOf();
    await runWriterEval([OPUS], [episode], io, copy);
    const page = files[`${OPUS}/episode-1.md`];
    expect(page).toContain(WRITING.recap);
    expect(page).toContain("Elijah heckles.");
    expect(page).toContain(`0:04 The laugh 1 | ${RIGHT[1]}`);
    expect(page).toContain("Van Til");
    expect(page).toMatch(/Left out the Margin note on Bavinck/);
    expect(files[`${OPUS}/episode-1.cleaned.vtt`]).toContain("Van Til");
    expect(JSON.parse(files[`${OPUS}/episode-1.json`])).toHaveProperty("recap");
  });

  it("has a judge read what would publish, counting findings in the results and quoting them only in the page", async () => {
    const { io, files, asked } = evalOf({
      findings: madeUp({
        findings: [
          {
            kind: "verdict",
            piece: "Show notes",
            quote: "Nobody ducks.",
            why: "Nobody says so.",
          },
          {
            kind: "family",
            piece: "Recap",
            quote: "a child, Zebedee",
            why: "A child's name.",
          },
        ],
      }),
    });
    await runWriterEval([OPUS], [episode], io, copy);
    const judged = asked.find((a) => a.model === JUDGE);
    expect(judged?.request.prompt).toContain(WRITING.recap);
    expect(tables(files["results.md"])[2]).toMatchObject({
      "Judge's findings": "2 (1 family, 1 verdict)",
    });
    expect(files["results.md"]).not.toContain("Zebedee");
    expect(files[`${OPUS}/episode-1.md`]).toContain("Zebedee");
  });

  it.each([
    [
      "can't be reached",
      madeUp(new Error("529 overloaded for org-made-up")),
      "the call to Anthropic's API failed (529)",
    ],
    [
      "answers in another shape",
      madeUp({ findings: "none" }),
      "Claude's answer isn't a list of findings",
    ],
  ])(
    "says so when the judge %s, not that it found nothing",
    async (_, findings, why) => {
      const { io, files, log } = evalOf({ findings });
      expect(await runWriterEval([OPUS], [episode], io, copy)).toBe(0);
      expect(tables(files["results.md"])[2]).toMatchObject({
        "Judge's findings": "0, with 1 Episode not judged",
      });
      expect(log).toContain(`The judge gave no answer on Episode 1: ${why}`);
    }
  );

  it("says when another model was tried in one's place, since the score is then not its own", async () => {
    const { io, files, log } = evalOf({ fallback: "claude-opus-4-8" });
    await runWriterEval([OPUS], [episode], io, copy);
    expect(files["results.md"]).toContain(
      `${OPUS} declined 1 of its 2 requests, and claude-opus-4-8 was tried in its place`
    );
    expect(files[`${OPUS}/episode-1.md`]).toContain(
      `Writing the page: ${OPUS} declined it, so claude-opus-4-8 was tried in its place.`
    );
    expect(log).toContain(
      `claude-opus-4-8 judged Episode 1: ${JUDGE} declined it`
    );
  });

  it("gives the judge's cost apart from the models'", async () => {
    const { io, files } = evalOf();
    await runWriterEval([HAIKU, OPUS], [episode], io, copy);
    expect(files["results.md"]).toContain("The judge cost $12.00 more.");
  });

  it("says why a model gave no answer, but not why a guard refused one, which can hold a name", async () => {
    const { io, files } = evalOf({
      cleanup: madeUp(cues(["Zebedee", ...RAW.slice(1)])),
      writing: madeUp(new Error("Claude stopped before finishing")),
    });
    await runWriterEval([OPUS], [episode], io, copy);
    expect(files["results.md"]).toContain(
      `${OPUS} gave no answer to 1 of its 2 requests: Claude stopped before finishing`
    );
    expect(files["results.md"]).not.toContain("Zebedee");
  });

  it("posts only the status of an API error, whose message can name the account", async () => {
    const { io, files } = evalOf({
      writing: madeUp(new Error("429 rate limit for organization org-made-up")),
    });
    await runWriterEval([OPUS], [episode], io, copy);
    expect(files["results.md"]).toContain(
      "the call to Anthropic's API failed (429)"
    );
    expect(files["results.md"]).not.toContain("org-made-up");
  });

  it("doesn't ask the judge about a page with nothing written", async () => {
    const { io, files, asked } = evalOf({
      writing: madeUp(new Error("overloaded")),
    });
    await runWriterEval([OPUS], [episode], io, copy);
    expect(asked.some((a) => a.model === JUDGE)).toBe(false);
    expect(tables(files["results.md"])[2]).toMatchObject({
      "Pieces kept": "0 of 5",
      "Judge's findings": "0, with 1 Episode not judged",
    });
  });

  it.each([
    ["isn't on a cue", { at: 3, right: ["Van Til"] }],
    ["the raw Transcript already has", { at: 4, right: ["Elijah"] }],
    ["the corrected one lacks", { at: 4, right: ["Bavinck"] }],
  ])("refuses a misheard name that %s", async (_, wrong) => {
    const { io, questions } = evalOf();
    await expect(
      runWriterEval([OPUS], [{ ...episode, misheard: [wrong] }], io, copy)
    ).rejects.toThrow(`Episode 1's misheard "${wrong.right[0]}"`);
    expect(questions).toEqual([]);
  });
});

describe("siteLookup", () => {
  afterEach(() => jest.restoreAllMocks());

  // In the Passage endpoint's own shape (src/lib/passage.ts).
  const answering = (status: number, body: unknown) => {
    const spy = fakeFetch(() => madeUpResponse(body, { status }));
    return { spy, lookUp: siteLookup("https://example.com", fetch) };
  };

  it.each([
    ["Ephesians 2:8", "Ephesians 2:8"],
    ["Ephesians 2:8-9", "Ephesians 2:8–9"],
    ["1 John 4:7-5:2", "1 John 4:7–5:2"],
    ["Psalm 23", "Psalm 23"],
    ["Psalms 1-3", "Psalms 1–3"],
    ["Jude 3", "Jude 3"],
  ])("gives %s as the verses asked for", async (given, reference) => {
    const { spy, lookUp } = answering(200, {
      ok: true,
      reference,
      html: "<p>Made up</p>",
      url: "https://www.esv.org/",
    });
    const found = await lookUp(given);
    const wanted = parseReference(given);
    if (found === null || wanted === null) throw new Error("No passage");
    expect(found.reference).toBe(reference);
    expect(isWhatWasAsked(wanted, found)).toBe(true);
    expect(
      new URL(String(spy.mock.calls[0][0])).searchParams.get("reference")
    ).toBe(given);
  });

  it("never makes a whole chapter look like a verse, since the endpoint doesn't say where it ends", async () => {
    const { lookUp } = answering(200, {
      ok: true,
      reference: "Hosea 4",
      html: "<p>Made up</p>",
      url: "https://www.esv.org/",
    });
    expect((await lookUp("Hosea 4"))?.last.verse).toBe(Infinity);
  });

  it("finds none for a passage the ESV hasn't, and throws when the endpoint can't answer", async () => {
    const missing = answering(404, { ok: false, error: "not-found" });
    expect(await missing.lookUp("John 3:99")).toBeNull();
    const down = answering(502, { ok: false, error: "unavailable" });
    await expect(down.lookUp("John 3:16")).rejects.toThrow("answered 502");
  });
});

// Each Markdown table's one row, by its heading's words. The first is null, so
// [1] is the cleanup's and [2] the writing's.
function tables(markdown: string): (Record<string, string> | null)[] {
  const found: (Record<string, string> | null)[] = [null];
  const cells = (line: string) =>
    line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
  const lines = markdown.split("\n");
  lines.forEach((line, i) => {
    if (!/^\| -/.test(line)) return;
    const values = cells(lines[i + 1]);
    found.push(
      Object.fromEntries(
        cells(lines[i - 1]).map((name, n) => [name, values[n]])
      )
    );
  });
  return found;
}
