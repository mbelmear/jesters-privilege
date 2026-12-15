import { content } from "@/content";
import { getEpisodes, getTranscript } from "@/content/feed";
import {
  runEpisodeWriter,
  type EpisodeModel,
  type EpisodeWriterIO,
  type WritableEpisode,
} from "@/lib/episode-writer";

const now = new Date("2026-11-20T12:00:00Z");
const daysAgo = (days: number) =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

const prophets: WritableEpisode = {
  guid: "ep-3",
  title: "Mockery and the Prophets",
  publishedAt: daysAgo(2),
  transcriptUrl: null,
  feedNotesHtml:
    "<p>Elijah mocks the prophets of Baal on Mount Carmel.</p><p>Is sarcasm a gift of the Spirit?</p>",
};
const TRANSCRIPT = [
  "WEBVTT",
  "",
  "00:00:00.000 --> 00:00:04.000",
  "So Martin Luther walks into a tavern, and Dan",
  "",
  "00:00:04.000 --> 00:00:08.000",
  "says Redeemer Church had it coming, a Christian church. Only a C.S. Lewis",
  "fan and John the Baptist agree with Calvin.",
  "",
].join("\n");

const PASSING =
  "Elijah heckles the prophets of Baal, and Dan takes notes. Then Martin Luther gets his turn, and nobody's pope is safe.";

// The model's answer: a Recap, and the names it says are in it.
const answer = (
  recap: string,
  { jesters = [], others = [] }: { jesters?: string[]; others?: string[] } = {}
) => ({ recap, jesters, others });
const passing = answer(PASSING, {
  jesters: ["Dan"],
  others: ["Elijah", "Martin Luther"],
});

// A transcripts branch holding `files`, where every Episode has the Transcript
// above, and a fake model that gives `answers` in turn, throwing any that is
// an Error. Every answer and error in this file is made up.
function branch({
  files = {},
  answers = [passing],
  transcripts = { "ep-3": TRANSCRIPT, "ep-2": TRANSCRIPT, "ep-1": TRANSCRIPT },
}: {
  files?: Record<string, string>;
  answers?: unknown[];
  transcripts?: Record<string, string>;
} = {}) {
  const log: string[] = [];
  const asked: Parameters<EpisodeModel>[0][] = [];
  const left = [...answers];
  const model: EpisodeModel = async (request) => {
    asked.push(request);
    const next = left.length > 1 ? left.shift() : left[0];
    if (next instanceof Error) throw next;
    return next;
  };
  const io: EpisodeWriterIO = {
    isSaved: async (fileName) => fileName in files,
    transcript: async ({ guid }) => transcripts[guid] ?? null,
    model,
    save: async (fileName, text) => {
      files[fileName] = text;
    },
    log: (line) => log.push(line),
  };
  const recap = (guid: string): unknown => {
    const pieces = JSON.parse(files[`${guid}.json`]) as { recap: unknown };
    return pieces.recap;
  };
  return { io, files, log, asked, recap };
}

const copy = {
  voiceGuide: content.voiceGuide,
  jesters: content.jesters.map(({ name }) => name),
  neverNamed: ["Redeemer"],
};
const scheduled = { now, anyAge: false, pullRequest: false };

describe("runEpisodeWriter", () => {
  it("saves a Recap that passes its guard, in the Episode's own file", async () => {
    const { io, recap, log } = branch();
    expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
    expect(recap("ep-3")).toEqual({ status: "written", text: PASSING });
    expect(log).toEqual([
      '::notice::Saved the Recap of "Mockery and the Prophets" in ep-3.json',
    ]);
  });

  it("never rewrites a saved file, so a hand edit to it sticks", async () => {
    const files = { "ep-3.json": "edited by hand" };
    const { io, asked, log } = branch({ files });
    const byHand = { ...scheduled, anyAge: true };
    expect(await runEpisodeWriter([prophets], io, copy, byHand)).toBe(0);
    expect(files).toEqual({ "ep-3.json": "edited by hand" });
    expect(asked).toEqual([]);
    expect(log).toEqual(["::notice::Every Episode has its AI-written pieces"]);
  });

  describe("by age", () => {
    const fresh = { ...prophets, publishedAt: daysAgo(6) };
    const fool = {
      ...prophets,
      guid: "ep-2",
      title: "The Holy Fool",
      publishedAt: daysAgo(8),
    };
    const pastors = {
      ...prophets,
      guid: "ep-1",
      title: "Celebrity Pastors",
      publishedAt: daysAgo(22),
    };

    it("writes only an Episode in its first week on a scheduled run, naming the older ones without failing", async () => {
      const { io, files, log } = branch();
      expect(
        await runEpisodeWriter([fresh, fool, pastors], io, copy, scheduled)
      ).toBe(0);
      expect(Object.keys(files)).toEqual(["ep-3.json"]);
      expect(log).toEqual([
        '::notice::Left without AI-written pieces, being older than 7 days: "The Holy Fool", "Celebrity Pastors". Run workflow on Transcribe writes them.',
        '::notice::Saved the Recap of "Mockery and the Prophets" in ep-3.json',
      ]);
    });

    it("writes an Episode of any age on a run started by hand", async () => {
      const { io, files } = branch();
      await runEpisodeWriter([fresh, fool, pastors], io, copy, {
        ...scheduled,
        anyAge: true,
      });
      expect(Object.keys(files)).toEqual([
        "ep-3.json",
        "ep-2.json",
        "ep-1.json",
      ]);
    });
  });

  it("leaves an Episode with no Transcript for a later run", async () => {
    const { io, files, asked, log } = branch({ transcripts: {} });
    expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
    expect(files).toEqual({});
    expect(asked).toEqual([]);
    expect(log).toEqual([
      '::notice::"Mockery and the Prophets" has no Transcript to write from yet',
    ]);
  });

  it("says once that it's off without a key, and reads and asks for nothing", async () => {
    const { io, files, log } = branch();
    const transcript = jest.fn(io.transcript);
    const off = { ...io, model: null, transcript };
    const two = [prophets, { ...prophets, guid: "ep-2" }];
    expect(await runEpisodeWriter(two, off, copy, scheduled)).toBe(0);
    expect(transcript).not.toHaveBeenCalled();
    expect(files).toEqual({});
    expect(log).toEqual([
      "::notice::The Episode writer is off: ANTHROPIC_API_KEY isn't set, so no Episode gets AI-written pieces (docs/deploy.md, Episode writer)",
    ]);
  });

  it("never asks the model on a pull request's run, even given a key", async () => {
    const { io, files, asked, log } = branch();
    const pullRequest = { ...scheduled, pullRequest: true };
    expect(await runEpisodeWriter([prophets], io, copy, pullRequest)).toBe(0);
    expect(asked).toEqual([]);
    expect(files).toEqual({});
    expect(log).toEqual([
      '::notice::A pull request\'s run never calls Claude, which costs money. Once merged, the next run would write for: "Mockery and the Prophets"',
    ]);
  });

  it("saves nothing when the model fails, so the next run asks again, and goes on to the next Episode", async () => {
    const { io, files, log } = branch({
      answers: [new Error("529 overloaded"), passing],
    });
    const second = { ...prophets, guid: "ep-2", title: "The Holy Fool" };
    expect(
      await runEpisodeWriter([prophets, second], io, copy, scheduled)
    ).toBe(0);
    expect(Object.keys(files)).toEqual(["ep-2.json"]);
    expect(log[0]).toBe(
      '::warning::No Recap written for "Mockery and the Prophets": 529 overloaded'
    );
  });

  it.each([
    null,
    "a Recap",
    { recap: PASSING },
    { recap: 1, jesters: [], others: [] },
  ])(
    "saves nothing when the answer isn't a Recap and its names: %j",
    async (wrong) => {
      const { io, files, log } = branch({ answers: [wrong] });
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(files).toEqual({});
      expect(log).toEqual([
        "::warning::No Recap written for \"Mockery and the Prophets\": the model's answer isn't a Recap and the names in it",
      ]);
    }
  );

  it("fails the run when a paid-for Recap can't be saved", async () => {
    const { io, log } = branch();
    const full = {
      ...io,
      save: async () => {
        throw new Error("ENOSPC: no space left");
      },
    };
    expect(await runEpisodeWriter([prophets], full, copy, scheduled)).toBe(1);
    expect(log).toEqual([
      '::error::Couldn\'t save ep-3.json for "Mockery and the Prophets": ENOSPC: no space left',
    ]);
  });

  it("gives the model the Episode's words without markup, the voice guide and the names to spell", async () => {
    const { io, asked } = branch();
    await runEpisodeWriter([prophets], io, copy, scheduled);
    expect(asked).toHaveLength(1);
    const { system, prompt, schema } = asked[0];
    for (const text of [
      ...content.voiceGuide.rules,
      ...content.voiceGuide.examples,
      "Michael Belmear",
    ]) {
      expect(system).toContain(text);
    }
    expect(prompt).toContain("Mockery and the Prophets");
    expect(prompt).toContain(
      "Elijah mocks the prophets of Baal on Mount Carmel. Is sarcasm a gift of the Spirit?"
    );
    expect(prompt).toContain(
      "So Martin Luther walks into a tavern, and Dan says Redeemer Church had it coming, a Christian church. Only a C.S. Lewis fan and John the Baptist agree with Calvin."
    );
    expect(prompt).not.toMatch(/WEBVTT|-->|<p>/);
    expect(schema).toMatchObject({
      type: "object",
      required: ["recap", "jesters", "others"],
      additionalProperties: false,
    });
  });

  // Each Recap is checked against the Feed notes and Transcript above. `names`
  // is what the model says it named.
  describe("the Recap's guard", () => {
    async function pieceFor(
      recap: string,
      names: { jesters?: string[]; others?: string[] } = {}
    ) {
      const {
        io,
        recap: saved,
        log,
      } = branch({
        answers: [answer(recap, names)],
      });
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      return { piece: saved("ep-3"), log };
    }
    const failed = (reason: string) => ({ status: "failed", reason });

    it("saves a Recap that fails as failed, with its reason, and says so", async () => {
      const { piece, log } = await pieceFor("Elijah heckles the prophets.");
      const reason = "it has 1 sentence, not 2 or 3";
      expect(piece).toEqual(failed(reason));
      expect(log).toEqual([
        `::warning::The Recap of "Mockery and the Prophets" failed its guard, so its page goes without one: ${reason}`,
      ]);
    });

    it.each([
      ["2 sentences", "Elijah heckles the prophets. Nobody ducks."],
      ["3 sentences", "Elijah heckles. Nobody ducks! Was that wise?"],
      [
        "an abbreviation and a quoted question inside one",
        "\u201cIs it a gift?\u201d asks Dan, citing St. Luther. Elijah has thoughts.",
      ],
      [
        "a name that only the Transcript has, in the possessive",
        "Martin Luther\u2019s jokes arrive late. Elijah\u2019s did not.",
      ],
      [
        "a word the Episode has in lowercase, hyphenated or quoted",
        "Elijah opens a \u201cTavern\u201d tab. The anti-Christian crowd leaves.",
      ],
      ["a Jester by full name", "Aaron Canen keeps score. Michael loses."],
      [
        "initials inside one",
        "Dan quotes C.S. Lewis at length. Aaron sighs. Michael laughs.",
      ],
      [
        "a capitalized word after a possessive",
        "Dan's Christian manners fail him. Michael's Calvin does no better.",
      ],
      ["initials at the end", "Elijah heckles. Dan reads C.S."],
      [
        "a quoted question with its speaker after it",
        "\u201cIs it a joke?\u201d Dan asks. Aaron sighs. Michael laughs.",
      ],
      [
        "the faith's and the calendar's own names",
        "Dan finds the Holy Spirit in the New Testament. Nobody laughs on an American Sunday.",
      ],
      [
        "a name after an ordinary opening word",
        "Then Elijah heckles. While Martin Luther waits, nobody ducks.",
      ],
    ])("passes %s", async (_, recap) => {
      const { piece } = await pieceFor(recap);
      expect(piece).toEqual({ status: "written", text: recap });
    });

    it("puts the Recap on one line", async () => {
      const { piece } = await pieceFor(" Elijah heckles.\n\nNobody  ducks. ");
      expect(piece).toEqual({
        status: "written",
        text: "Elijah heckles. Nobody ducks.",
      });
    });

    it.each([
      [
        "too many sentences",
        "One. Two. Three. Four.",
        "it has 4 sentences, not 2 or 3",
      ],
      [
        "a last sentence cut short",
        "Elijah heckles. Nobody ducks. And then",
        "its last sentence isn't finished",
      ],
      [
        "more than 400 characters",
        `Elijah heckles. ${"Nobody ducks and ".repeat(24)}leaves.`,
        "it has 431 characters, more than 400",
      ],
    ])("fails %s", async (_, recap, reason) => {
      expect((await pieceFor(recap)).piece).toEqual(failed(reason));
    });

    it("passes exactly 400 characters", async () => {
      const recap = `Elijah heckles. Nobody ${"a".repeat(376)}.`;
      expect(recap).toHaveLength(400);
      expect((await pieceFor(recap)).piece).toMatchObject({
        status: "written",
      });
    });

    it.each([
      [
        "someone the model lists who isn't in the Episode",
        "Wesley walks in. Nobody laughs.",
        { others: ["Wesley"] },
        'it has "Wesley", which isn\'t in the Feed notes or the Transcript',
      ],
      [
        "someone the model doesn't list",
        "Elijah heckles John Calvin. Nobody laughs.",
        {},
        'it has "John Calvin", which isn\'t in the Feed notes or the Transcript',
      ],
      [
        "someone unlisted who opens a sentence",
        "Spurgeon walks in with a cigar. Nobody laughs.",
        {},
        'it has "Spurgeon", which isn\'t in the Feed notes or the Transcript',
      ],
      [
        "someone unlisted after another's initials",
        "Dan quotes C.S. Spurgeon. Nobody laughs.",
        {},
        'it has "C.S. Spurgeon", which isn\'t in the Feed notes or the Transcript',
      ],
      [
        "one sentence that opens with initials",
        "C.S. Lewis gets quoted until nobody laughs.",
        {},
        "it has 1 sentence, not 2 or 3",
      ],
      [
        "an unlisted Jester with the wrong surname",
        "Dan Luther walks in. Nobody laughs.",
        {},
        'it has "Dan Luther", which isn\'t in the Feed notes or the Transcript',
      ],
      [
        "a fourth Jester named after a comma",
        "Our fourth Jester, Elijah, mocks the prophets. Nobody laughs.",
        { others: ["Elijah"] },
        'it calls "Elijah" a Jester',
      ],
      [
        "a fourth Jester named before a comma",
        "Elijah, a Jester before it was cool, mocks. Nobody laughs.",
        { others: ["Elijah"] },
        'it calls "Elijah" a Jester',
      ],
      [
        "a name whose words are only found apart",
        "Martin Carmel walks in. Nobody laughs.",
        { others: ["Martin Carmel"] },
        'it has "Martin Carmel", which isn\'t in the Feed notes or the Transcript',
      ],
      [
        "part of a longer word as a name",
        "Elijah meets Eli. Nobody laughs.",
        { others: ["Eli"] },
        'it has "Eli", which isn\'t in the Feed notes or the Transcript',
      ],
      [
        "a name that's never published, though the Episode says it",
        "Elijah visits Redeemer. Nobody laughs.",
        {},
        'it names "Redeemer"',
      ],
      [
        "a fourth Jester the model lists",
        "Elijah joins as a fool. Nobody laughs.",
        { jesters: ["Elijah"] },
        'it calls "Elijah" a Jester',
      ],
      [
        "a fourth Jester the model doesn't list",
        "The Jesters Dan, Elijah and Aaron meet. Nobody laughs.",
        {},
        'it calls "Elijah" a Jester',
      ],
      [
        "a Jester with the wrong surname",
        "Dan Luther walks in. Nobody laughs.",
        { jesters: ["Dan Luther"] },
        'it calls "Dan Luther" a Jester',
      ],
    ])("fails %s", async (_, recap, names, reason) => {
      expect((await pieceFor(recap, names)).piece).toEqual(failed(reason));
    });
  });

  // The fixture's Recaps are what tests and previews show, so they keep to the
  // rules a published one does, checked against the fixture's own words.
  it("would pass every Recap the fixture holds", async () => {
    const episodes = (await getEpisodes()).filter((e) => e.opening.byAi);
    expect(episodes.length).toBeGreaterThan(1);
    for (const episode of episodes) {
      const { io } = branch({ answers: [answer(episode.opening.text)] });
      const spoken = (await getTranscript(episode)) ?? [];
      const files: string[] = [];
      const real = {
        ...io,
        transcript: async () =>
          `WEBVTT\n\n00:00.000 --> 00:09.000\n${spoken.map(({ text }) => text).join(" ")}\n`,
        save: async (_: string, text: string) => {
          files.push(text);
        },
      };
      const byHand = { ...scheduled, anyAge: true };
      await runEpisodeWriter([episode], real, copy, byHand);
      expect(files.map((text): unknown => JSON.parse(text))).toEqual([
        { recap: { status: "written", text: episode.opening.text } },
      ]);
    }
  });
});
