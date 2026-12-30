import { content } from "@/content";
import { droppedLinks } from "@/content/dropped-links";
import { getEpisodes, getShowNotes, getTranscript } from "@/content/feed";
import {
  runEpisodeWriter,
  type EpisodeWriterIO,
  type WritableEpisode,
} from "@/lib/episode-writer";
import type { Spent } from "@/lib/model-prices";
import type { FoundPassage } from "@/lib/passage";
import { fakeModel, madeUp, type ModelAnswer } from "../../fake-model";

const now = new Date("2026-11-20T12:00:00Z");
const daysAgo = (days: number) =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

const prophets: WritableEpisode = {
  guid: "ep-3",
  title: "Mockery and the Prophets",
  type: "full",
  durationSeconds: 1800,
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
  "00:00:08.000 --> 00:00:12.500",
  "so they laugh",
  "",
  "00:00:12.500 --> 00:00:16.000",
  "and they laugh again",
  "",
].join("\n");

const PASSING =
  "Elijah heckles the prophets of Baal, and Dan takes notes. Then Martin Luther gets his turn, and nobody's pope is safe.";

// Chapters on the Transcript's own cue times, as the model answers them.
const CHAPTERS = [
  { at: 0, title: "Luther walks into a tavern" },
  { at: 4, title: "A Christian church has it coming" },
  { at: 8, title: "The first laugh" },
  { at: 12.5, title: "The second laugh" },
];

// The model's answer: a Recap, the names it says are in it, the Show notes'
// paragraphs, the Chapters, the Scripture Margin notes, the book and person
// ones, and the books the Feed notes link.
const answer = (
  recap: string,
  { jesters = [], others = [] }: { jesters?: string[]; others?: string[] } = {},
  showNotes: string[] = ["Elijah heckles.", "Nobody <em>ducks</em>."],
  chapters: unknown[] = CHAPTERS,
  marginNotes: unknown[] = [],
  namedNotes: unknown[] = [],
  books: unknown[] = []
) =>
  madeUp({
    recap,
    jesters,
    others,
    showNotes,
    chapters,
    marginNotes,
    namedNotes,
    books,
  });
const SHOW_NOTES = {
  status: "written",
  text: "<p>Elijah heckles.</p><p>Nobody <em>ducks</em>.</p>",
};
const passing = answer(PASSING, {
  jesters: ["Dan"],
  others: ["Elijah", "Martin Luther"],
});

const everyEpisode = {
  "ep-3": TRANSCRIPT,
  "ep-2": TRANSCRIPT,
  "ep-1": TRANSCRIPT,
};

// A transcripts branch holding `files`, where every Episode has the raw
// Transcript above and, unless `cleaned` says otherwise, a cleaned one that
// changes nothing. The fake model answers each job's calls in turn: `answers`
// for writing, `cleanups` for cleanup.
function branch({
  files = {},
  answers = [passing],
  cleanups = [],
  transcripts = everyEpisode,
  cleaned = everyEpisode,
  passages = {},
  spent = [],
}: {
  files?: Record<string, string>;
  answers?: ModelAnswer[];
  cleanups?: ModelAnswer[];
  transcripts?: Record<string, string>;
  cleaned?: Record<string, string>;
  // What the ESV lookup finds for each reference asked: a passage, null for
  // none, or an Error, which is thrown. One not listed finds none.
  passages?: Record<string, FoundPassage | null | Error>;
  // What Claude's calls use for each Episode, in turn.
  spent?: Spent[][];
} = {}) {
  const log: string[] = [];
  const { model, asked } = fakeModel({ writing: answers, cleanup: cleanups });
  const looked: string[] = [];
  const issues: { title: string; body: string }[] = [];
  const io: EpisodeWriterIO = {
    openIssue: async (title, body) => {
      issues.push({ title, body });
    },
    lookUpPassage: async (reference) => {
      looked.push(reference);
      const found = passages[reference] ?? null;
      if (found instanceof Error) throw found;
      return found;
    },
    saved: async (fileName) =>
      files[fileName] ?? cleaned[fileName.replace(".cleaned.vtt", "")] ?? null,
    transcript: async ({ guid }) => transcripts[guid] ?? null,
    model,
    spent: () => spent.shift() ?? [],
    save: async (fileName, text) => {
      files[fileName] = text;
    },
    log: (line) => log.push(line),
  };
  const recap = (guid: string): unknown => {
    const pieces = JSON.parse(files[`${guid}.json`]) as { recap: unknown };
    return pieces.recap;
  };
  const showNotes = (guid: string): unknown => {
    const pieces = JSON.parse(files[`${guid}.json`]) as { showNotes: unknown };
    return pieces.showNotes;
  };
  const chapters = (guid: string): unknown => {
    const pieces = JSON.parse(files[`${guid}.json`]) as { chapters: unknown };
    return pieces.chapters;
  };
  const marginNotes = (guid: string): unknown => {
    const pieces = JSON.parse(files[`${guid}.json`]) as {
      marginNotes: unknown;
    };
    return pieces.marginNotes;
  };
  const bookCards = (guid: string): unknown => {
    const pieces = JSON.parse(files[`${guid}.json`]) as { bookCards: unknown };
    return pieces.bookCards;
  };
  return {
    io,
    files,
    log,
    asked,
    looked,
    issues,
    recap,
    showNotes,
    chapters,
    marginNotes,
    bookCards,
  };
}

const copy = {
  voiceGuide: content.voiceGuide,
  jesters: content.jesters.map(({ name }) => name),
  neverNamed: ["Redeemer"],
  droppedLinks,
  names: ["Stańczyk", "Van Til", "Redeemer"],
  lexicon: [
    {
      term: "amillennialism",
      forms: ["amill"],
      mishearings: ["all male"],
      definition: "The view that the thousand years stand for the present age.",
    },
  ],
};
const scheduled = { now, anyAge: false, pullRequest: false };

describe("runEpisodeWriter", () => {
  it("saves a Recap, Show notes, Chapters, Margin notes and Book cards that pass their guards, in the Episode's own file", async () => {
    const { io, recap, showNotes, chapters, asked, log } = branch();
    expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
    expect(recap("ep-3")).toEqual({ status: "written", text: PASSING });
    expect(showNotes("ep-3")).toEqual(SHOW_NOTES);
    expect(chapters("ep-3")).toEqual({
      status: "written",
      chapters: [
        { startSeconds: 0, title: "Luther walks into a tavern" },
        { startSeconds: 4, title: "A Christian church has it coming" },
        { startSeconds: 8, title: "The first laugh" },
        { startSeconds: 12.5, title: "The second laugh" },
      ],
    });
    expect(asked).toHaveLength(1);
    expect(log).toEqual([
      '::notice::Saved the Recap of "Mockery and the Prophets" in ep-3.json',
      '::notice::Saved the Show notes of "Mockery and the Prophets" in ep-3.json',
      '::notice::Saved the Chapters of "Mockery and the Prophets" in ep-3.json',
      '::notice::Saved the Margin notes of "Mockery and the Prophets" in ep-3.json',
      '::notice::Saved the Book cards of "Mockery and the Prophets" in ep-3.json',
    ]);
  });

  it("says what each Episode cost and who wrote it, and warns of a model tried in another's place", async () => {
    const asked = "claude-opus-5-6";
    const tokens = { inputTokens: 100_000, outputTokens: 10_000 };
    const { io, log } = branch({
      spent: [
        [{ asked, model: asked, ...tokens }],
        [
          { asked, model: asked, ...tokens },
          { asked, model: "claude-opus-4-8", ...tokens },
        ],
      ],
    });
    const second = { ...prophets, guid: "ep-2", title: "Fools for Christ" };
    await runEpisodeWriter([prophets, second], io, copy, scheduled);
    // By Anthropic's prices of 2026-12-22: $0.60, and $0.60 + $0.75.
    expect(log.filter((line) => !line.includes("Saved the"))).toEqual([
      '::notice::Claude\'s work on "Mockery and the Prophets" cost $0.60, by claude-opus-5-6',
      '::notice::Claude\'s work on "Fools for Christ" cost $1.35, by claude-opus-5-6 and claude-opus-4-8',
      '::warning::claude-opus-5-6 declined a request for "Fools for Christ", so claude-opus-4-8 was tried in its place',
    ]);
  });

  it("never rewrites a saved file, so a hand edit to it sticks", async () => {
    const byHand = { ...scheduled, anyAge: true };
    const edited = JSON.stringify({
      recap: { status: "written", text: "Edited by hand. Still here." },
      showNotes: { status: "written", text: "<p>By hand.</p>" },
      chapters: { status: "failed", reason: "it has 3", tries: 3 },
      marginNotes: { status: "written", notes: [] },
      bookCards: { status: "written", books: [] },
    });
    const files = { "ep-3.json": edited };
    const { io, asked, log } = branch({ files });
    expect(await runEpisodeWriter([prophets], io, copy, byHand)).toBe(0);
    expect(files).toEqual({ "ep-3.json": edited });
    expect(asked).toEqual([]);
    expect(log).toEqual([
      "::notice::No Episode has an AI-written piece left to write",
    ]);
  });

  const byHand = {
    recap: { status: "written", text: "By hand. Still here." },
    showNotes: { status: "written", text: "<p>By hand.</p>" },
    chapters: {
      status: "written",
      chapters: [{ startSeconds: 4, title: "By hand" }],
    },
    marginNotes: {
      status: "written",
      notes: [{ kind: "scripture", startSeconds: 4, reference: "Jude 3" }],
    },
    bookCards: {
      status: "written",
      books: [{ title: "By hand", url: "https://example.com/by-hand" }],
    },
  };
  it.each([
    ["recap", "Recap"],
    ["showNotes", "Show notes"],
    ["chapters", "Chapters"],
    ["marginNotes", "Margin notes"],
    ["bookCards", "Book cards"],
  ] as const)(
    "writes only a missing %s, keeping what's saved",
    async (missing, named) => {
      const kept = { ...byHand, [missing]: undefined };
      const files = { "ep-3.json": JSON.stringify(kept) };
      const { io, log } = branch({ files });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(JSON.parse(files["ep-3.json"])).toEqual({
        ...byHand,
        [missing]: expect.objectContaining({ status: "written" }) as unknown,
      });
      expect(JSON.parse(files["ep-3.json"])).not.toEqual(byHand);
      expect(log).toEqual([
        `::notice::Saved the ${named} of "Mockery and the Prophets" in ep-3.json`,
      ]);
    }
  );

  it("leaves a saved file it can't read alone, and says so", async () => {
    const files = { "ep-3.json": "edited badly" };
    const { io, asked, log } = branch({ files, cleaned: {} });
    expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
    expect(files).toEqual({ "ep-3.json": "edited badly" });
    expect(asked).toEqual([]);
    expect(log).toEqual([
      "::warning::The AI-written pieces of \"Mockery and the Prophets\" are left as they are, since they can't be read: ep-3.json isn't JSON",
    ]);
  });

  it("leaves a file with a misspelt key alone, says so, and goes on to the next Episode", async () => {
    const { showNotes, ...others } = byHand;
    const misspelt = JSON.stringify({ ...others, shownotes: showNotes });
    const files: Record<string, string> = { "ep-3.json": misspelt };
    const fool = { ...prophets, guid: "ep-2", title: "The Holy Fool" };
    const { io, asked, log, recap } = branch({ files });
    expect(await runEpisodeWriter([prophets, fool], io, copy, scheduled)).toBe(
      0
    );
    expect(files["ep-3.json"]).toBe(misspelt);
    expect(recap("ep-2")).toEqual({ status: "written", text: PASSING });
    expect(asked).toHaveLength(1);
    expect(log[0]).toBe(
      '::warning::The AI-written pieces of "Mockery and the Prophets" are left as they are, since they can\'t be read: ep-3.json holds "shownotes", which names no piece: the pieces are "transcript", "recap", "showNotes", "chapters", "marginNotes" and "bookCards"'
    );
  });

  it("writes everything for an Episode whose file was emptied to {}", async () => {
    const { io, files, recap } = branch({ files: { "ep-3.json": "{}\n" } });
    await runEpisodeWriter([prophets], io, copy, scheduled);
    expect(Object.keys(files)).toEqual(["ep-3.json"]);
    expect(recap("ep-3")).toEqual({ status: "written", text: PASSING });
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
        '::notice::Left lacking AI-written pieces, being older than 7 days: "The Holy Fool", "Celebrity Pastors". Run workflow on Transcribe writes them.',
        '::notice::Saved the Recap of "Mockery and the Prophets" in ep-3.json',
        '::notice::Saved the Show notes of "Mockery and the Prophets" in ep-3.json',
        '::notice::Saved the Chapters of "Mockery and the Prophets" in ep-3.json',
        '::notice::Saved the Margin notes of "Mockery and the Prophets" in ep-3.json',
        '::notice::Saved the Book cards of "Mockery and the Prophets" in ep-3.json',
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

  it("leaves an Episode whose saved Transcript can't be used, says so, and goes on to the next", async () => {
    const { io, files, asked, log } = branch();
    const read = io.transcript;
    io.transcript = async (episode) => {
      if (episode.guid === "ep-3") throw new Error("ep-3.vtt isn't WebVTT");
      return read(episode);
    };
    const fool = { ...prophets, guid: "ep-2", title: "The Holy Fool" };
    expect(await runEpisodeWriter([prophets, fool], io, copy, scheduled)).toBe(
      0
    );
    expect(Object.keys(files)).toEqual(["ep-2.json"]);
    expect(asked).toHaveLength(1);
    expect(log[0]).toBe(
      "::warning::No AI-written pieces for \"Mockery and the Prophets\", whose Transcript can't be used: ep-3.vtt isn't WebVTT"
    );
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
      "::notice::The Episode writer is off: ANTHROPIC_API_KEY isn't set, so no Episode gets AI-written pieces (docs/episode-writer.md, The switch)",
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

  it("saves only the failure when the model fails, and goes on to the next Episode", async () => {
    const { io, recap, log } = branch({
      answers: [madeUp(new Error("529 overloaded")), passing],
    });
    const second = { ...prophets, guid: "ep-2", title: "The Holy Fool" };
    expect(
      await runEpisodeWriter([prophets, second], io, copy, scheduled)
    ).toBe(0);
    expect(recap("ep-3")).toEqual({
      status: "failed",
      reason: "529 overloaded",
      tries: 1,
    });
    expect(recap("ep-2")).toEqual({ status: "written", text: PASSING });
    expect(log[0]).toBe(
      '::notice::No Recap, Show notes, Chapters, Margin notes or Book cards written for "Mockery and the Prophets": 529 overloaded'
    );
  });

  it.each([
    null,
    "a Recap",
    { recap: PASSING },
    { recap: 1, jesters: [], others: [], showNotes: [] },
    { recap: PASSING, jesters: [], others: [], showNotes: "<p>One.</p>" },
    { recap: PASSING, jesters: [], others: [], showNotes: ["One."] },
    {
      recap: PASSING,
      jesters: [],
      others: [],
      showNotes: ["One."],
      chapters: [{ at: "0", title: "Luther" }],
    },
    {
      recap: PASSING,
      jesters: [],
      others: [],
      showNotes: ["One."],
      chapters: CHAPTERS,
      marginNotes: [{ at: 0 }],
    },
    {
      recap: PASSING,
      jesters: [],
      others: [],
      showNotes: ["One."],
      chapters: CHAPTERS,
      marginNotes: [],
      namedNotes: [],
      books: [{ title: "Orthodoxy", author: null }],
    },
  ])(
    "saves only the failure when the answer isn't a Recap, its names, Show notes, Chapters, Margin notes and books: %j",
    async (wrong) => {
      const { io, recap, log } = branch({ answers: [madeUp(wrong)] });
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(recap("ep-3")).toMatchObject({ status: "failed", tries: 1 });
      expect(log).toEqual([
        "::notice::No Recap, Show notes, Chapters, Margin notes or Book cards written for \"Mockery and the Prophets\": the model's answer isn't a Recap, the names in it, Show notes, Chapters, Margin notes and books",
      ]);
    }
  );

  it("fails the run when a paid-for Recap can't be saved", async () => {
    const { io, log } = branch();
    const full = {
      ...io,
      save: async () => {
        // Made up.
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
    // The names to spell, but never the Jesters' own church among them.
    expect(system).toContain("Stańczyk, Van Til.");
    expect(prompt).toContain("Mockery and the Prophets");
    expect(prompt).toContain(
      "Elijah mocks the prophets of Baal on Mount Carmel. Is sarcasm a gift of the Spirit?"
    );
    // Each cue with its start, which a Chapter copies.
    expect(prompt).toContain(
      [
        "[0] So Martin Luther walks into a tavern, and Dan",
        "[4] says Redeemer Church had it coming, a Christian church. Only a C.S. Lewis fan and John the Baptist agree with Calvin.",
        "[8] so they laugh",
        "[12.5] and they laugh again",
      ].join("\n")
    );
    expect(prompt).not.toMatch(/WEBVTT|-->|<p>/);
    expect(schema).toMatchObject({
      type: "object",
      required: [
        "recap",
        "jesters",
        "others",
        "showNotes",
        "chapters",
        "marginNotes",
        "namedNotes",
        "books",
      ],
      additionalProperties: false,
    });
  });

  describe("the cleaned Transcript", () => {
    // Made up, in the shape Whisper gave Episodes 1 to 3 (read 2026-12-18): a
    // space before each cue's words, its times to the millisecond.
    const RAW = [
      "WEBVTT",
      "",
      "00:00:00.000 --> 00:00:04.500",
      " so stanchik walks into a tavern & says",
      "",
      "00:00:04.500 --> 00:01:08.120",
      " it's only a joke and nobody laughs at the jokes he tells",
      "",
      "01:02:03.004 --> 01:02:09.000",
      " then van teal went home",
      "",
    ].join("\n");
    const GOOD = [
      { at: 0, text: "So Stańczyk walks into a tavern & says," },
      {
        at: 4.5,
        text: "“It’s only a joke,” and nobody laughs at the jokes he tells.",
      },
      { at: 3723.004, text: "Then van Teal went home." },
    ];
    const CLEANED = [
      "WEBVTT",
      "",
      "00:00:00.000 --> 00:00:04.500",
      "So Stańczyk walks into a tavern &amp; says,",
      "",
      "00:00:04.500 --> 00:01:08.120",
      "“It’s only a joke,” and nobody laughs at the jokes he tells.",
      "",
      "01:02:03.004 --> 01:02:09.000",
      "Then van Teal went home.",
      "",
    ].join("\n");
    const uncleaned = (
      cues: unknown,
      more: Parameters<typeof branch>[0] = {}
    ) =>
      branch({
        transcripts: { "ep-3": RAW },
        cleaned: {},
        cleanups: [madeUp({ cues })],
        ...more,
      });
    const failed = (reason: string, tries = 1) => ({
      transcript: { status: "failed", reason, tries },
      recap: { status: "written", text: PASSING },
      showNotes: SHOW_NOTES,
      // The raw Transcript here has no cue where the answer's second starts.
      chapters: {
        status: "failed",
        reason:
          'no cue starts at 4 seconds, where "A Christian church has it coming" does',
        tries,
      },
      marginNotes: { status: "written", notes: [] },
      bookCards: { status: "written", books: [] },
    });

    it("is saved as a file of its own with the raw one's cue times, before the Recap", async () => {
      const { io, files, log } = uncleaned(GOOD);
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(Object.keys(files)).toEqual(["ep-3.cleaned.vtt", "ep-3.json"]);
      expect(files["ep-3.cleaned.vtt"]).toBe(CLEANED);
      expect(JSON.parse(files["ep-3.json"])).toEqual({
        recap: expect.objectContaining({ status: "failed" }) as unknown,
        showNotes: SHOW_NOTES,
        chapters: failed("").chapters,
        marginNotes: failed("").marginNotes,
        bookCards: failed("").bookCards,
      });
      expect(log[0]).toBe(
        '::notice::Saved the cleaned Transcript of "Mockery and the Prophets" in ep-3.cleaned.vtt'
      );
    });

    it("comes from the raw cues and the names to spell, and is what the Recap is written from", async () => {
      const { io, asked } = uncleaned(GOOD);
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(asked.map(({ job }) => job)).toEqual(["cleanup", "writing"]);
      const [cleanup, writing] = asked;
      for (const name of [...copy.names, ...copy.jesters]) {
        expect(cleanup.system).toContain(name);
      }
      expect(cleanup.prompt).toContain(
        '{"at":0,"text":"so stanchik walks into a tavern & says"}'
      );
      expect(cleanup.prompt).toContain('{"at":3723.004,"text":"then van teal');
      expect(writing.prompt).toContain("So Stańczyk walks into a tavern");
      expect(writing.prompt).not.toContain("stanchik");
    });

    it.each([
      ["drops a cue", GOOD.slice(0, 2), "it has 2 cues, not 3"],
      [
        "adds a cue",
        [...GOOD, { at: 3730, text: "Amen." }],
        "it has 4 cues, not 3",
      ],
      [
        "changes a cue's time",
        GOOD.map((cue, i) => (i === 1 ? { ...cue, at: 4.6 } : cue)),
        "its cue 2 starts at 4.6 seconds, not 4.5",
      ],
      [
        "empties a cue",
        GOOD.map((cue, i) => (i === 2 ? { ...cue, text: " " } : cue)),
        "its cue at 3723.004 seconds has no words",
      ],
      [
        "leaves a cue only punctuation",
        GOOD.map((cue, i) => (i === 2 ? { ...cue, text: "…" } : cue)),
        "its cue at 3723.004 seconds has no words",
      ],
      [
        "changes more than 10% of the words",
        GOOD.map((cue, i) =>
          i === 2 ? { ...cue, text: "Then Van Til left." } : cue
        ),
        "it changes 4 of 24 words, more than 10%",
      ],
      [
        "keeps every word but adds more than 10%",
        GOOD.map((cue, i) =>
          i === 2
            ? { ...cue, text: "Then van Teal went home, and all was well." }
            : cue
        ),
        "it changes 5 of 24 words, more than 10%",
      ],
    ])(
      "is refused when the cleanup %s, and recorded as failed",
      async (_, cues, reason) => {
        const { io, files, log, asked } = uncleaned(cues, {
          answers: [answer("Elijah heckles. Nobody ducks.")],
        });
        expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
        expect(Object.keys(files)).toEqual(["ep-3.json"]);
        expect(JSON.parse(files["ep-3.json"])).toEqual({
          ...failed(reason),
          recap: { status: "written", text: "Elijah heckles. Nobody ducks." },
        });
        expect(log[0]).toBe(
          `::notice::The cleaned Transcript of "Mockery and the Prophets" failed its guard, so its page shows the raw one: ${reason} (try 1 of 3)`
        );
        // The Recap is written from the raw one instead,
        // without the names to spell, which its guard wouldn't find there.
        expect(asked[1].prompt).toContain("so stanchik walks");
        expect(asked[1].system).not.toContain("Stańczyk");
      }
    );

    it("passes at exactly 10% of the words changed", async () => {
      const raw =
        "WEBVTT\n\n00:00.000 --> 00:09.000\none two three four five six seven eight nine ten\n";
      const cleanup = (text: string) =>
        branch({
          transcripts: { "ep-3": raw },
          cleaned: {},
          cleanups: [madeUp({ cues: [{ at: 0, text }] })],
        });
      const one = cleanup("One two three four five six seven eight nine TIN.");
      await runEpisodeWriter([prophets], one.io, copy, scheduled);
      expect(Object.keys(one.files)).toContain("ep-3.cleaned.vtt");
      const two = cleanup("One two three four five six seven eight wine tin.");
      await runEpisodeWriter([prophets], two.io, copy, scheduled);
      expect(Object.keys(two.files)).not.toContain("ep-3.cleaned.vtt");
    });

    it("is never rewritten once saved, so a hand edit sticks, and only the missing Recap is asked for", async () => {
      const files = { "ep-3.cleaned.vtt": CLEANED };
      const { io, asked } = uncleaned(GOOD, { files });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(files["ep-3.cleaned.vtt"]).toBe(CLEANED);
      expect(asked.map(({ job }) => job)).toEqual(["writing"]);
    });

    it("is written again once its file is deleted, leaving the saved Recap alone", async () => {
      const json = JSON.stringify({
        recap: { status: "written", text: "Edited by hand. Still here." },
        showNotes: SHOW_NOTES,
        chapters: failed("", 3).chapters,
        marginNotes: failed("").marginNotes,
        bookCards: failed("").bookCards,
      });
      const files: Record<string, string> = { "ep-3.json": json };
      const { io, asked } = uncleaned(GOOD, { files });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(files).toEqual({ "ep-3.json": json, "ep-3.cleaned.vtt": CLEANED });
      expect(asked.map(({ job }) => job)).toEqual(["cleanup"]);
    });

    it("isn't asked for again once it failed three times", async () => {
      const files = { "ep-3.json": JSON.stringify(failed("it has 2 cues", 3)) };
      const { io, asked, log } = uncleaned(GOOD, { files });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(asked).toEqual([]);
      expect(log).toEqual([
        "::notice::No Episode has an AI-written piece left to write",
      ]);
    });

    it("keeps its recorded failure when the Recap can't be written, and both are asked for again", async () => {
      const first = uncleaned(GOOD.slice(1), {
        answers: [madeUp(new Error("529 overloaded"))],
      });
      await runEpisodeWriter([prophets], first.io, copy, scheduled);
      expect(JSON.parse(first.files["ep-3.json"])).toMatchObject({
        transcript: { reason: "it has 2 cues, not 3", tries: 1 },
        recap: { reason: "529 overloaded", tries: 1 },
      });
      const next = uncleaned(GOOD, { files: first.files });
      await runEpisodeWriter([prophets], next.io, copy, scheduled);
      expect(next.asked.map(({ job }) => job)).toEqual(["cleanup", "writing"]);
    });

    it.each([
      ["fails", madeUp(new Error("529 overloaded")), "529 overloaded"],
      [
        "answers something else",
        madeUp({ cues: [{ at: "0", text: "So" }] }),
        "the model's answer isn't a list of cues",
      ],
    ])(
      "leaves the whole Episode for the next run when the model %s",
      async (_, cleanup, problem) => {
        const { io, files, asked, log } = uncleaned([], {
          cleanups: [cleanup],
        });
        expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
        expect(JSON.parse(files["ep-3.json"])).toEqual({
          transcript: { status: "failed", reason: problem, tries: 1 },
        });
        expect(asked).toHaveLength(1);
        expect(log).toEqual([
          `::notice::No cleaned Transcript written for "Mockery and the Prophets", so the rest of its page's text waits for the next run with it: ${problem} (try 1 of 3)`,
        ]);
      }
    );

    it("takes back its recorded failure once a later try passes", async () => {
      const saved = failed("it has 2 cues", 2);
      const chapters = {
        status: "written",
        chapters: [{ startSeconds: 0, title: "By hand" }],
      };
      const { io, files, asked } = uncleaned(GOOD, {
        files: { "ep-3.json": JSON.stringify({ ...saved, chapters }) },
      });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(files["ep-3.cleaned.vtt"]).toBe(CLEANED);
      expect(JSON.parse(files["ep-3.json"])).toEqual({
        recap: saved.recap,
        showNotes: saved.showNotes,
        chapters,
        marginNotes: saved.marginNotes,
        bookCards: saved.bookCards,
      });
      expect(asked.map(({ job }) => job)).toEqual(["cleanup"]);
    });

    it("stops holding the rest back once the model has given none three times, and opens an issue", async () => {
      const { io, files, asked, issues, log } = uncleaned([], {
        cleanups: [madeUp(new Error("529 overloaded"))],
        answers: [answer("Elijah heckles. Nobody ducks.")],
      });
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(asked.map(({ job }) => job)).toEqual(["cleanup", "cleanup"]);
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(1);
      expect(asked.map(({ job }) => job).slice(2)).toEqual([
        "cleanup",
        "writing",
      ]);
      expect(asked[3].prompt).toContain("so stanchik walks");
      expect(JSON.parse(files["ep-3.json"])).toMatchObject({
        transcript: { status: "failed", reason: "529 overloaded", tries: 3 },
        recap: { status: "written" },
      });
      expect(issues).toHaveLength(1);
      expect(issues[0].body).toContain(
        "- cleaned Transcript: `529 overloaded`"
      );
      expect(log).toContain(
        '::notice::No cleaned Transcript written for "Mockery and the Prophets", so the rest of its page\'s text is written from the raw one: 529 overloaded (try 3 of 3)'
      );
    });

    it("still opens its issue when the rest can't be saved", async () => {
      const files: Record<string, string> = {
        "ep-3.json": JSON.stringify({
          transcript: { status: "failed", reason: "529 overloaded", tries: 2 },
        }),
      };
      const { io, issues, log } = uncleaned([], { files });
      let saves = 0;
      const filling = {
        ...io,
        save: async (fileName: string, text: string) => {
          // Made up.
          if (++saves > 1) throw new Error("ENOSPC: no space left");
          await io.save(fileName, text);
        },
      };
      expect(await runEpisodeWriter([prophets], filling, copy, scheduled)).toBe(
        1
      );
      expect(issues).toHaveLength(1);
      expect(log).toContain(
        '::error::Couldn\'t save ep-3.json for "Mockery and the Prophets": ENOSPC: no space left'
      );
    });

    it("says nothing of the rest when it's already saved when the model fails", async () => {
      const json = JSON.stringify({ ...failed("", 3), transcript: undefined });
      const { io, log } = uncleaned([], {
        files: { "ep-3.json": json },
        cleanups: [madeUp(new Error("529 overloaded"))],
      });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(log).toEqual([
        '::notice::No cleaned Transcript written for "Mockery and the Prophets": 529 overloaded (try 1 of 3)',
      ]);
    });

    it("fails the run when it can't be saved, and goes on to the next Episode", async () => {
      const { io, log } = uncleaned(GOOD, {
        transcripts: { "ep-3": RAW, "ep-2": RAW },
      });
      const full = {
        ...io,
        save: async () => {
          // Made up.
          throw new Error("ENOSPC: no space left");
        },
      };
      const second = { ...prophets, guid: "ep-2", title: "The Holy Fool" };
      expect(
        await runEpisodeWriter([prophets, second], full, copy, scheduled)
      ).toBe(1);
      expect(log).toEqual([
        '::error::Couldn\'t save ep-3.cleaned.vtt for "Mockery and the Prophets": ENOSPC: no space left',
        '::error::Couldn\'t save ep-2.cleaned.vtt for "The Holy Fool": ENOSPC: no space left',
      ]);
    });
  });

  describe("a piece that fails", () => {
    const TOO_SHORT = "Elijah heckles the prophets.";
    const REASON = "it has 1 sentence, not 2 or 3";
    const failing = answer(TOO_SHORT);

    it("is tried again on the next run, its count of tries rising each time", async () => {
      const { io, files, recap, asked } = branch({ answers: [failing] });
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(recap("ep-3")).toEqual({
        status: "failed",
        reason: REASON,
        tries: 1,
      });
      const { showNotes } = JSON.parse(files["ep-3.json"]) as {
        showNotes: unknown;
      };
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(recap("ep-3")).toEqual({
        status: "failed",
        reason: REASON,
        tries: 2,
      });
      expect(JSON.parse(files["ep-3.json"])).toMatchObject({ showNotes });
      expect(asked).toHaveLength(2);
    });

    it("is saved when the second try passes", async () => {
      const { io, recap, issues } = branch({ answers: [failing, passing] });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(0);
      expect(recap("ep-3")).toEqual({ status: "written", text: PASSING });
      expect(issues).toEqual([]);
    });

    it("counts a failure saved with no count as one try", async () => {
      const recap = { status: "failed", reason: "by hand" };
      const files = { "ep-3.json": JSON.stringify({ recap }) };
      const { io, recap: saved } = branch({ files, answers: [failing] });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(saved("ep-3")).toMatchObject({ tries: 2 });
    });

    it("counts a try only for the pieces still lacking when the model fails", async () => {
      const { io, files } = branch({
        answers: [failing, madeUp(new Error("529 overloaded"))],
      });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      const before = JSON.parse(files["ep-3.json"]) as object;
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(JSON.parse(files["ep-3.json"])).toEqual({
        ...before,
        recap: { status: "failed", reason: "529 overloaded", tries: 2 },
      });
    });

    it("opens one issue on the third failure, naming the Episode, the piece and the last reason, and is never tried again", async () => {
      const { io, recap, asked, issues, log } = branch({
        answers: [answer("One. Two. Three. Four."), failing],
      });
      const codes = [];
      for (let run = 1; run <= 5; run++) {
        codes.push(await runEpisodeWriter([prophets], io, copy, scheduled));
      }
      expect(codes).toEqual([0, 0, 1, 0, 0]);
      expect(asked).toHaveLength(3);
      expect(recap("ep-3")).toEqual({
        status: "failed",
        reason: REASON,
        tries: 3,
      });
      expect(issues).toHaveLength(1);
      expect(issues[0].title).toBe(
        'AI-written pieces failed for "Mockery and the Prophets"'
      );
      expect(issues[0].body).toContain(`- Recap: \`${REASON}\``);
      expect(issues[0].body).toContain("`ep-3.json`");
      expect(issues[0].body).not.toContain("Show notes:");
      expect(log).toContain(
        '::error::Gave up on the Recap of "Mockery and the Prophets" after 3 tries, and reported it in an issue'
      );
    });

    it("shares its issue with the others that failed for the last time beside it", async () => {
      const { io, issues } = branch({
        answers: [madeUp(new Error("529 overloaded"))],
      });
      for (let run = 1; run <= 4; run++) {
        await runEpisodeWriter([prophets], io, copy, scheduled);
      }
      expect(issues).toHaveLength(1);
      expect(issues[0].body.match(/^- .*529 overloaded.*$/gm)).toHaveLength(5);
    });

    it("keeps its last try when its issue can't be opened, so the next run opens it", async () => {
      const { io, recap, issues, log } = branch({ answers: [failing] });
      const offline = {
        ...io,
        openIssue: async () => {
          // Made up.
          throw new Error("gh: HTTP 502");
        },
      };
      await runEpisodeWriter([prophets], io, copy, scheduled);
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(await runEpisodeWriter([prophets], offline, copy, scheduled)).toBe(
        1
      );
      expect(recap("ep-3")).toMatchObject({ status: "failed", tries: 2 });
      expect(log.at(-1)).toBe(
        '::error::Couldn\'t open an issue for the Recap of "Mockery and the Prophets", which failed 3 times, so the next run tries again: gh: HTTP 502'
      );
      expect(await runEpisodeWriter([prophets], io, copy, scheduled)).toBe(1);
      expect(issues).toHaveLength(1);
      expect(recap("ep-3")).toMatchObject({ tries: 3 });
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
    const failed = (reason: string) => ({
      status: "failed",
      reason,
      tries: 1,
    });

    it("saves a Recap that fails as failed, with its reason, and says so", async () => {
      const { piece, log } = await pieceFor("Elijah heckles the prophets.");
      const reason = "it has 1 sentence, not 2 or 3";
      expect(piece).toEqual(failed(reason));
      expect(log[0]).toBe(
        `::notice::The Recap of "Mockery and the Prophets" failed its guard, so its page goes without one: ${reason} (try 1 of 3)`
      );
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

  // Each is checked against these Feed notes, whose second link is dropped.
  describe("the Show notes' guard", () => {
    const BOOK = "https://www.amazon.com/dp/B0C9N1DB9N?a=b&ref=clp_hp_h_pc";
    const SOCIAL = "https://www.instagram.com/jestersprivilegepod/";
    const linked = {
      ...prophets,
      feedNotesHtml: `Elijah mocks the prophets of Baal. Read <a href="${BOOK.replace("&", "&amp;")}">Frame</a> at frame.org<br /><br /><a href="${SOCIAL}">Instagram</a>`,
    };
    const KEPT = `Read <a href="${BOOK.replace("&", "&amp;")}">Frame</a>.`;
    async function pieceOf(episode: WritableEpisode, showNotes: string[]) {
      const written = branch({ answers: [answer(PASSING, {}, showNotes)] });
      expect(
        await runEpisodeWriter([episode], written.io, copy, scheduled)
      ).toBe(0);
      return { ...written, piece: written.showNotes("ep-3") };
    }
    const pieceFor = (...showNotes: string[]) => pieceOf(linked, showNotes);

    it("asks for three paragraphs of a full Episode, the King's Word among them, with no Jester credited on a guess and no family named", async () => {
      const { asked } = await pieceFor(KEPT);
      expect(asked[0].prompt).toContain("Write three paragraphs");
      expect(asked[0].prompt).toContain("200 to 300 words");
      expect(asked[0].prompt).toContain("the King's Word");
      expect(asked[0].prompt).toContain("doesn't say who is speaking");
      expect(asked[0].prompt).toContain("the Jesters' families");
    });

    it.each([
      ["a Bonus Episode", "bonus", 317],
      ["a trailer", "trailer", 60],
      ["a Bonus Episode just under 15 minutes", "bonus", 899],
    ] as const)(
      "asks for one paragraph of %s, and refuses two",
      async (_, type, durationSeconds) => {
        const short = { ...linked, type, durationSeconds };
        const { asked, piece } = await pieceOf(short, [KEPT]);
        expect(asked[0].prompt).toContain("Write one paragraph");
        expect(asked[0].prompt).toContain("60 to 120 words");
        expect(piece).toMatchObject({ status: "written" });
        expect((await pieceOf(short, [KEPT, "Two."])).piece).toEqual({
          status: "failed",
          reason: "they have 2 paragraphs, more than 1",
          tries: 1,
        });
      }
    );

    it("lets a Bonus Episode of 15 minutes have up to three, and a short full Episode too", async () => {
      const three = [KEPT, "Two.", "Three."];
      for (const episode of [
        { ...linked, type: "bonus" as const, durationSeconds: 900 },
        { ...linked, durationSeconds: 300 },
      ]) {
        expect((await pieceOf(episode, three)).piece).toMatchObject({
          status: "written",
        });
        expect((await pieceOf(episode, [...three, "Four."])).piece).toEqual({
          status: "failed",
          reason: "they have 4 paragraphs, more than 3",
          tries: 1,
        });
      }
    });

    it("gives the model each link to keep, with its exact address, and none to drop", async () => {
      const { asked } = await pieceFor(KEPT);
      expect(asked[0].prompt).toContain(
        `{"address":"${BOOK}","words":"Frame"}`
      );
      expect(asked[0].prompt).not.toContain(SOCIAL);
    });

    it.each([
      ["three paragraphs", [KEPT, "Two.", "Three."]],
      ["a bare & in a kept address", [`Read <a href="${BOOK}">Frame</a>.`]],
      [
        "a kept link again, under other words",
        [KEPT, KEPT.replace("Frame", "It")],
      ],
      ["an address the Feed notes spell out", [`${KEPT} Or go to frame.org.`]],
      ["it in the possessive", [`${KEPT} It's frame.org's best.`]],
      ["it at a paragraph's end", [`${KEPT} Or frame.org`, "Two."]],
      ["degrees", [`${KEPT} Dan has an M.Div/Th.M.`]],
      ["an ordinary stop with no space", [`${KEPT} So it goes...and goes.`]],
    ])("passes %s", async (_, showNotes) => {
      expect((await pieceFor(...showNotes)).piece).toMatchObject({
        status: "written",
      });
    });

    it("passes a kept email link that shows its address", async () => {
      const { io, showNotes } = branch({
        answers: [
          answer(PASSING, {}, [
            '<a href="mailto:hi@frame.org">hi@frame.org</a>',
          ]),
        ],
      });
      const emailed = {
        ...prophets,
        feedNotesHtml: `${prophets.feedNotesHtml}<a href="mailto:hi@frame.org">Email</a>`,
      };
      await runEpisodeWriter([emailed], io, copy, scheduled);
      expect(showNotes("ep-3")).toMatchObject({ status: "written" });
    });

    it("saves them sanitized, each paragraph on its own", async () => {
      const { piece } = await pieceFor(
        `${KEPT}<script>alert(1)</script>`,
        "<h2>Two.</h2>",
        "<p>Three.</p>"
      );
      expect(piece).toEqual({
        status: "written",
        text: `<p>Read <a href="${BOOK.replace("&", "&amp;")}" target="_blank" rel="noopener noreferrer">Frame</a>.</p><p>Two.</p><p>Three.</p>`,
      });
    });

    it("saves a failure with its reason, keeping the Recap, and says so", async () => {
      const { piece, recap, log } = await pieceFor("No link.");
      const reason = `they lack the link ${BOOK}`;
      expect(piece).toEqual({ status: "failed", reason, tries: 1 });
      expect(recap("ep-3")).toMatchObject({ status: "written" });
      expect(log).toContain(
        `::notice::The Show notes of "Mockery and the Prophets" failed their guard, so its page shows its Feed notes: ${reason} (try 1 of 3)`
      );
    });

    it.each([
      ["a kept link dropped", ["Read Frame."], `they lack the link ${BOOK}`],
      [
        "a link's address changed",
        ['Read <a href="https://www.amazon.com/dp/B0C9N1DB9N">Frame</a>.'],
        `they lack the link ${BOOK}`,
      ],
      [
        "an affiliate tag added beside the real link",
        [KEPT, `<a href="${BOOK}&tag=jester-20">Again</a>`],
        `they add the link ${BOOK}&tag=jester-20`,
      ],
      [
        "a link added",
        [`${KEPT} <a href="https://example.com/">More</a>`],
        "they add the link https://example.com/",
      ],
      [
        "a dropped link kept",
        [`${KEPT} <a href="${SOCIAL}">Instagram</a>`],
        `they add the link ${SOCIAL}`,
      ],
      [
        "a kept link no one can see",
        [`Read Frame.<a href="${BOOK}"> </a>`],
        `they lack the link ${BOOK}`,
      ],
      [
        "an address added as words",
        [`${KEPT} See example.com/frame.`],
        'they spell out the address "example.com/frame"',
      ],
      [
        "an address hidden at a paragraph's end",
        [`${KEPT} See example.com`, "Two."],
        'they spell out the address "example.com"',
      ],
      [
        "a one-letter domain added as words",
        [`${KEPT} Join t.me/jesters.`],
        'they spell out the address "t.me/jesters"',
      ],
      [
        "a short link added as words",
        [`${KEPT} Watch at youtu.be/abc123.`],
        'they spell out the address "youtu.be/abc123"',
      ],
      [
        "part of a kept address as words",
        [`${KEPT} It's on amazon.com.`],
        'they spell out the address "amazon.com"',
      ],
      [
        "a kept link that reads as another address",
        [`<a href="${BOOK}">https://example.com</a>`],
        'they spell out the address "https://example.com"',
      ],
      [
        "four paragraphs",
        [KEPT, "Two.", "Three.", "Four."],
        "they have 4 paragraphs, more than 3",
      ],
      [
        "a fourth paragraph hidden behind line breaks",
        [KEPT, "Two.<br>Still two?<br><br>Four."],
        "they have 4 paragraphs, more than 3",
      ],
      [
        "a list run long",
        [KEPT, "<ul><li>Two</li><li>Three</li><li>Four</li></ul>"],
        "they have 4 paragraphs, more than 3",
      ],
      ["no words", [" ", "<em></em>"], "they have no words"],
      [
        "the Jesters' church named",
        [`${KEPT} Redeemer approves.`],
        'they name "Redeemer"',
      ],
    ])("fails %s", async (_, showNotes, reason) => {
      expect((await pieceFor(...showNotes)).piece).toEqual({
        status: "failed",
        reason,
        tries: 1,
      });
    });
  });

  // Each is checked against the cue times of `many`, below.
  describe("the Chapters' guard", () => {
    async function pieceFor(chapters: unknown[]) {
      const written = branch({
        answers: [answer(PASSING, { jesters: ["Dan"] }, undefined, chapters)],
        transcripts: { "ep-3": many },
        cleaned: { "ep-3": many },
      });
      expect(
        await runEpisodeWriter([prophets], written.io, copy, scheduled)
      ).toBe(0);
      return { ...written, piece: written.chapters("ep-3") };
    }
    // Cues every 5.25 seconds from 0.08.
    const at = (i: number) => Math.round((0.08 + i * 5.25) * 1000) / 1000;
    const stamp = (seconds: number) =>
      `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${(seconds % 60).toFixed(3).padStart(6, "0")}`;
    const many = `WEBVTT\n\n${Array.from(
      { length: 21 },
      (_, i) =>
        `${stamp(at(i))} --> ${stamp(at(i) + 5)}\nElijah mocks, and Dan quotes Martin Luther.\n`
    ).join("\n")}`;
    const chaptersAt = (...starts: number[]) =>
      starts.map((start, i) => ({ at: start, title: `Laugh ${i + 1}` }));
    const first = (count: number) =>
      chaptersAt(...Array.from({ length: count }, (_, i) => at(i)));

    it("asks for as many as the talk has turns, each copying a line's start", async () => {
      const { asked } = await pieceFor(first(4));
      expect(asked[0].prompt).toContain("as many as the discussion has turns");
      expect(asked[0].prompt).toContain("never more than 20");
      expect(asked[0].prompt).toContain("[5.33] Elijah mocks");
    });

    it.each([
      ["none", []],
      ["1", first(1)],
      ["20", first(20)],
      ["4 spread out", chaptersAt(at(1), at(3), at(4), at(8))],
    ])("passes %s", async (_, chapters) => {
      expect((await pieceFor(chapters)).piece).toEqual({
        status: "written",
        chapters: chapters.map(({ at: startSeconds, title }) => ({
          startSeconds,
          title,
        })),
      });
    });

    it("puts each title on one line", async () => {
      const [one, ...rest] = first(4);
      const { piece } = await pieceFor([
        { ...one, title: " Elijah\n heckles " },
        ...rest,
      ]);
      expect(piece).toMatchObject({
        chapters: [{ title: "Elijah heckles" }, {}, {}, {}],
      });
    });

    it("saves a failure with its reason, keeping the rest, and says so", async () => {
      const { piece, recap, showNotes, log } = await pieceFor(first(21));
      const reason = "there are 21, more than 20";
      expect(piece).toEqual({ status: "failed", reason, tries: 1 });
      expect(recap("ep-3")).toMatchObject({ status: "written" });
      expect(showNotes("ep-3")).toMatchObject({ status: "written" });
      expect(log).toContain(
        `::notice::The Chapters of "Mockery and the Prophets" failed their guard, so its page has none: ${reason} (try 1 of 3)`
      );
    });

    it.each([
      [
        "one between two cues",
        chaptersAt(at(0), at(1), 12, at(3)),
        'no cue starts at 12 seconds, where "Laugh 3" does',
      ],
      [
        "one rounded to the second",
        chaptersAt(0, at(1), at(2), at(3)),
        'no cue starts at 0 seconds, where "Laugh 1" does',
      ],
      [
        "one past the end",
        chaptersAt(at(0), at(1), at(2), 900),
        'no cue starts at 900 seconds, where "Laugh 4" does',
      ],
      [
        "two out of order",
        chaptersAt(at(0), at(2), at(1), at(3)),
        '"Laugh 3" starts no later than "Laugh 2" before it',
      ],
      [
        "two at the same moment",
        chaptersAt(at(0), at(1), at(1), at(3)),
        '"Laugh 3" starts no later than "Laugh 2" before it',
      ],
      [
        "one with no title",
        first(4).map((c, i) => (i === 1 ? { ...c, title: " " } : c)),
        "the one at 5.33 seconds has no words in its title",
      ],
      [
        "the Jesters' church named",
        first(4).map((c, i) =>
          i === 1 ? { ...c, title: "How redeemer laughs" } : c
        ),
        'they name "Redeemer"',
      ],
    ])("fails %s", async (_, chapters, reason) => {
      expect((await pieceFor(chapters)).piece).toEqual({
        status: "failed",
        reason,
        tries: 1,
      });
    });
  });

  describe("the Scripture Margin notes' guard", () => {
    // Cues of a few seconds each, about Ephesians, the first saying where.
    const SPOKEN = [
      "WEBVTT",
      "",
      "00:00:00.000 --> 00:00:04.000",
      "Turn with me to Ephesians 2:8, because Dan",
      "",
      "00:00:04.000 --> 00:00:08.000",
      "thinks the grave robbers fable proves the lamp was lit",
      "",
      "00:00:08.000 --> 00:00:12.500",
      "and so they laugh",
      "",
      "00:00:12.500 --> 00:00:16.000",
      "and they laugh again",
      "",
    ].join("\n");
    // Made up in the shape esvLookup (src/worker/adapters.ts) returns: the
    // words are invented, so no ESV text is in the repo (ADR 0006).
    const found = (
      reference: string,
      words: string,
      [from, to]: [[number, number], [number, number]]
    ): FoundPassage => ({
      reference,
      html: `<p><b>${from[1]}</b>${words} (<a href="http://www.esv.org">ESV</a>)</p>`,
      first: { chapter: from[0], verse: from[1] },
      last: { chapter: to[0], verse: to[1] },
    });
    const EPHESIANS = found(
      "Ephesians 2:8",
      "Never seen these passage words outside the fake lookup.",
      [
        [2, 8],
        [2, 8],
      ]
    );

    async function notesFor(
      marginNotes: unknown[],
      passages: Record<string, FoundPassage | null | Error>,
      transcript = SPOKEN
    ) {
      const written = branch({
        answers: [
          answer(
            PASSING,
            { jesters: ["Dan"] },
            undefined,
            undefined,
            marginNotes
          ),
        ],
        transcripts: { "ep-3": transcript },
        cleaned: { "ep-3": transcript },
        passages,
      });
      expect(
        await runEpisodeWriter([prophets], written.io, copy, scheduled)
      ).toBe(0);
      return { ...written, piece: written.marginNotes("ep-3") };
    }

    it("saves a note whose reference was said aloud at its cue", async () => {
      const { piece, log } = await notesFor(
        [{ at: 0, reference: "Ephesians 2:8" }],
        { "Ephesians 2:8": EPHESIANS }
      );
      expect(piece).toEqual({
        status: "written",
        notes: [
          { kind: "scripture", startSeconds: 0, reference: "Ephesians 2:8" },
        ],
      });
      expect(log).toContain(
        '::notice::Saved the Margin notes of "Mockery and the Prophets" in ep-3.json'
      );
    });

    it.each([
      [
        "one the ESV has no passage for",
        "Hezekiah 2:8",
        {},
        "the ESV has no such passage",
      ],
      [
        "one the ESV API moves to another verse",
        "Ephesians 2:80",
        {
          "Ephesians 2:80": found("Ephesians 2:10", "Other words.", [
            [2, 10],
            [2, 10],
          ]),
        },
        "the ESV API gave Ephesians 2:10 for it",
      ],
      [
        "one in a form the passage route refuses",
        "Ephesians 2:8a",
        { "Ephesians 2:8a": EPHESIANS },
        "the passage route can't take it",
      ],
    ])("drops %s, and says so", async (_, reference, passages, reason) => {
      const { piece, log, looked } = await notesFor(
        [{ at: 0, reference }],
        passages
      );
      expect(piece).toEqual({ status: "written", notes: [] });
      expect(log).toContain(
        `::notice::Left out the Margin note on ${reference} at 0 seconds in "Mockery and the Prophets": ${reason}`
      );
      if (reason === "the passage route can't take it") {
        expect(looked).toEqual([]);
      }
    });

    // A Transcript of a cue every 5 seconds, each line given.
    const spoken = (...lines: string[]) =>
      `WEBVTT\n\n${lines
        .map((line, i) => {
          const at = (n: number) =>
            `00:${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}.000`;
          return `${at(i * 5)} --> ${at(i * 5 + 5)}\n${line}\n`;
        })
        .join("\n")}`;
    const GENESIS = found("Genesis 1:26–28", "Made up words.", [
      [1, 26],
      [1, 28],
    ]);
    const CORINTHIANS = found("1 Corinthians 13:4", "Made up words.", [
      [13, 4],
      [13, 4],
    ]);
    // Words of a passage, made up, that a cue of SPOKEN quotes.
    const QUOTED = found(
      "Ephesians 2:9",
      "And then the grave robbers fable proves the lamp was lit, and so it was done to them.",
      [
        [2, 9],
        [2, 9],
      ]
    );

    it.each([
      [
        "said with its verse",
        "Ephesians 2:8",
        SPOKEN,
        { "Ephesians 2:8": EPHESIANS },
      ],
      [
        "said as a number and a word",
        "1 Corinthians 13:4",
        spoken("as First Corinthians 13 verse 4 has it"),
        { "1 Corinthians 13:4": CORINTHIANS },
      ],
      [
        "said a line before its cue, with its range",
        "Genesis 1:26-28",
        spoken(
          "I see Genesis 1, 26 through 28 as",
          "God's creative purpose, right?"
        ),
        { "Genesis 1:26-28": GENESIS },
      ],
      [
        "said as the Psalms",
        "Psalm 23",
        spoken("over in Psalms 23 David says"),
        {
          "Psalm 23": found("Psalm 23", "Made up words.", [
            [23, 1],
            [23, 6],
          ]),
        },
      ],
      [
        "said by the Song's other name",
        "Song of Solomon 2:1",
        spoken("the Song of Songs 2 verse 1 is"),
        {
          "Song of Solomon 2:1": found(
            "Song of Solomon 2:1",
            "Made up words.",
            [
              [2, 1],
              [2, 1],
            ]
          ),
        },
      ],
    ])(
      "keeps one %s, saved as the ESV writes it",
      async (_, reference, transcript, passages) => {
        // Each is said in the first cue; the range's note is on the second.
        const at = reference.startsWith("Genesis") ? 5 : 0;
        const { piece } = await notesFor(
          [{ at, reference }],
          passages,
          transcript
        );
        expect(piece).toEqual({
          status: "written",
          notes: [
            {
              kind: "scripture",
              startSeconds: at,
              reference: Object.values(passages)[0].reference,
            },
          ],
        });
      }
    );

    it("keeps one whose words are quoted near its cue, though it isn't named", async () => {
      const { piece } = await notesFor(
        [{ at: 8, reference: "Ephesians 2:9" }],
        {
          "Ephesians 2:9": QUOTED,
        }
      );
      expect(piece).toMatchObject({
        notes: [{ startSeconds: 8, reference: "Ephesians 2:9" }],
      });
    });

    it.each([
      ["another verse", spoken("Turn with me to Ephesians 2:8, because")],
      ["another chapter", spoken("Turn with me to Ephesians 3:9, because")],
      ["only its book", spoken("Turn with me to Ephesians, because")],
      [
        "it far from its cue",
        spoken(
          "Ephesians 2:9 is where we start",
          ...Array.from({ length: 12 }, () => "and so they laugh")
        ),
      ],
      ["five words of it", spoken("and so it was done, or so he said")],
    ])(
      "drops one neither said aloud nor quoted near its cue, as with %s",
      async (_, transcript) => {
        // The far one is said at 0 seconds.
        const last = transcript.includes("is where we start") ? 60 : 0;
        const { piece, log } = await notesFor(
          [{ at: last, reference: "Ephesians 2:9" }],
          { "Ephesians 2:9": QUOTED },
          transcript
        );
        expect(piece).toEqual({ status: "written", notes: [] });
        expect(log).toContain(
          `::notice::Left out the Margin note on Ephesians 2:9 at ${last} seconds in "Mockery and the Prophets": it isn't said aloud there, nor are its words quoted or echoed`
        );
      }
    );

    it("never sends the ESV's text to the model, nor saves it", async () => {
      const { asked, files, piece } = await notesFor(
        [
          { at: 0, reference: "Ephesians 2:8" },
          { at: 8, reference: "Ephesians 2:9" },
        ],
        { "Ephesians 2:8": EPHESIANS, "Ephesians 2:9": QUOTED }
      );
      expect(piece).toMatchObject({ notes: [{}, {}] });
      const sent = JSON.stringify(asked);
      const saved = JSON.stringify(files);
      const unsaid = "Never seen these passage words";
      expect(EPHESIANS.html).toContain(unsaid);
      expect(sent).not.toContain(unsaid);
      expect(saved).not.toContain(unsaid);
      // Each search finds what is there.
      expect(sent).toContain("Turn with me to Ephesians 2:8");
      expect(saved).toContain("Ephesians 2:9");
    });

    it("fails the piece when the ESV API can't answer, keeping the rest, and says so", async () => {
      const { piece, showNotes, log } = await notesFor(
        [{ at: 0, reference: "Ephesians 2:8" }],
        // Made up.
        { "Ephesians 2:8": new Error("The ESV API answered 503") }
      );
      const reason =
        "the ESV API couldn't check them: The ESV API answered 503";
      expect(piece).toEqual({ status: "failed", reason, tries: 1 });
      expect(showNotes("ep-3")).toMatchObject({ status: "written" });
      expect(log).toContain(
        `::notice::The Margin notes of "Mockery and the Prophets" failed to be checked, so its page has none: ${reason} (try 1 of 3)`
      );
    });

    it("fails the piece without ESV_API_KEY, when there are notes to check", async () => {
      const written = branch({
        answers: [
          answer(PASSING, { jesters: ["Dan"] }, undefined, undefined, [
            { at: 0, reference: "Ephesians 2:8" },
          ]),
        ],
        transcripts: { "ep-3": SPOKEN },
        cleaned: { "ep-3": SPOKEN },
      });
      const io = { ...written.io, lookUpPassage: null };
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(written.marginNotes("ep-3")).toEqual({
        status: "failed",
        reason: "ESV_API_KEY isn't set, so no reference could be checked",
        tries: 1,
      });
    });

    it("keeps one a speaker echoes without quoting or naming it", async () => {
      const { piece } = await notesFor(
        [{ at: 0, reference: "Ephesians 2:9" }],
        { "Ephesians 2:9": QUOTED },
        spoken("some robbers in a grave, a fable if you ask me")
      );
      expect(piece).toMatchObject({
        notes: [{ kind: "scripture", reference: "Ephesians 2:9" }],
      });
    });

    it("asks for each passage quoted, named or alluded to, in the forms the passage route takes", async () => {
      const { asked } = await notesFor([], {});
      const { prompt } = asked[0];
      expect(prompt).toContain("credits it to the wrong book");
      expect(prompt).toContain("Scripture Margin notes");
      for (const form of [
        "Ephesians 2:8-9",
        "1 Corinthians 13:4",
        "Psalm 23",
        "Jude 3",
      ]) {
        expect(prompt).toContain(form);
      }
    });

    it("drops one not at the start of a cue", async () => {
      const { piece, log } = await notesFor(
        [{ at: 2, reference: "Ephesians 2:8" }],
        { "Ephesians 2:8": EPHESIANS }
      );
      expect(piece).toEqual({ status: "written", notes: [] });
      expect(log).toContain(
        '::notice::Left out the Margin note on Ephesians 2:8 at 2 seconds in "Mockery and the Prophets": no cue starts at 2 seconds'
      );
    });
  });

  describe("the book and person Margin notes' guard", () => {
    // Feed notes holding a link to keep, to a book they name.
    const linked: WritableEpisode = {
      ...prophets,
      feedNotesHtml:
        '<p>Elijah mocks the prophets of Baal. Dan recommends <a href="https://example.com/abolition">The Abolition of Man</a>.</p>',
    };
    const LINK = "https://example.com/abolition";

    async function notesFor(
      namedNotes: unknown[],
      {
        showNotes = [`Dan recommends <a href="${LINK}">a book</a>.`],
        marginNotes = [],
        passages = {},
        transcript = TRANSCRIPT,
      }: {
        showNotes?: string[];
        marginNotes?: unknown[];
        passages?: Record<string, FoundPassage | null | Error>;
        transcript?: string;
      } = {}
    ) {
      const written = branch({
        answers: [
          answer(
            PASSING,
            { jesters: ["Dan"] },
            showNotes,
            undefined,
            marginNotes,
            namedNotes
          ),
        ],
        passages,
        transcripts: { "ep-3": transcript },
        cleaned: { "ep-3": transcript },
      });
      expect(
        await runEpisodeWriter([linked], written.io, copy, scheduled)
      ).toBe(0);
      return { ...written, piece: written.marginNotes("ep-3") };
    }

    it("keeps a person said near their cue, and a book the Feed notes name, with its link", async () => {
      const { piece } = await notesFor([
        { at: 4, kind: "person", name: "C.S. Lewis", link: null },
        { at: 8, kind: "book", name: "The Abolition of Man", link: LINK },
      ]);
      expect(piece).toEqual({
        status: "written",
        notes: [
          { kind: "person", startSeconds: 4, name: "C.S. Lewis" },
          {
            kind: "book",
            startSeconds: 8,
            name: "The Abolition of Man",
            url: LINK,
          },
        ],
      });
    });

    it("saves a book's author when the Transcript names them, and otherwise keeps the note without, and says so", async () => {
      const book = { at: 8, kind: "book", link: LINK };
      const name = "The Abolition of Man";
      const saved = { kind: "book", startSeconds: 8, name, url: LINK };
      const confirmed = await notesFor([
        { ...book, name, author: "C.S. Lewis" },
      ]);
      expect(confirmed.piece).toEqual({
        status: "written",
        notes: [{ ...saved, author: "C.S. Lewis" }],
      });
      const unconfirmed = await notesFor([
        { ...book, name, author: "J.R.R. Tolkien" },
      ]);
      expect(unconfirmed.piece).toEqual({ status: "written", notes: [saved] });
      expect(unconfirmed.log).toContain(
        '::notice::Left J.R.R. Tolkien off the Margin note on The Abolition of Man at 8 seconds in "Mockery and the Prophets": neither the Feed notes nor the Transcript names them'
      );
    });

    it("never saves an author with a person, nor a book by the Jesters' church", async () => {
      const { piece } = await notesFor([
        {
          at: 4,
          kind: "person",
          name: "C.S. Lewis",
          author: "C.S. Lewis",
          link: null,
        },
        {
          at: 8,
          kind: "book",
          name: "The Abolition of Man",
          author: "Redeemer Church",
          link: LINK,
        },
      ]);
      expect(piece).toEqual({
        status: "written",
        notes: [{ kind: "person", startSeconds: 4, name: "C.S. Lewis" }],
      });
    });

    it.each([
      [
        "naming someone neither source holds",
        { at: 4, kind: "person", name: "Cornelius Van Til", link: null },
        "neither the Feed notes nor the Transcript near it name Cornelius Van Til",
      ],
      [
        "sharing only a word with a name said",
        { at: 4, kind: "person", name: "Lewis Carroll", link: null },
        "neither the Feed notes nor the Transcript near it name Lewis Carroll",
      ],
      [
        "with a link the Feed notes don't hold",
        {
          at: 4,
          kind: "person",
          name: "C.S. Lewis",
          link: "https://example.com/lewis",
        },
        "the Feed notes don't hold its link, https://example.com/lewis",
      ],
      [
        "not at the start of a cue",
        { at: 5, kind: "person", name: "C.S. Lewis", link: null },
        "no cue starts at 5 seconds",
      ],
      [
        "naming the Jesters' church",
        { at: 4, kind: "book", name: "Redeemer", link: null },
        'it names "Redeemer"',
      ],
    ])("drops one %s, and says so", async (_, note, reason) => {
      const { piece, log } = await notesFor([note]);
      expect(piece).toEqual({ status: "written", notes: [] });
      expect(log).toContain(
        `::notice::Left out the Margin note on ${note.name} at ${note.at} seconds in "Mockery and the Prophets": ${reason}`
      );
    });

    it("asks for books and people quoted or named, each with a link only from the Feed notes", async () => {
      const { asked } = await notesFor([]);
      const { prompt, schema } = asked[0];
      expect(prompt).toContain("book and person Margin notes");
      expect(prompt).toContain('<span data-note="person">');
      expect(JSON.stringify(schema)).toContain('"namedNotes"');
    });

    // The Feed notes as the Show notes' guard reads them, written as Margin
    // notes in the Show notes.
    const LEWIS = { at: 4, kind: "person", name: "C.S. Lewis", link: null };
    const BOOK = {
      at: 8,
      kind: "book",
      name: "The Abolition of Man",
      link: LINK,
    };

    const showNotesWith = (name: string) =>
      `Dan and a friend <span data-note="person">${name}</span> talk.`;

    it("holds a retried Show notes' notes to the Margin notes already saved", async () => {
      const files = {
        "ep-3.json": JSON.stringify({
          showNotes: { status: "failed", reason: "they have no words" },
          marginNotes: {
            status: "written",
            notes: [{ kind: "person", startSeconds: 4, name: "C.S. Lewis" }],
          },
        }),
      };
      const { io, showNotes } = branch({
        files,
        answers: [
          answer(PASSING, { jesters: ["Dan"] }, [showNotesWith("C.S. Lewis")]),
        ],
      });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(showNotes("ep-3")).toEqual({
        status: "written",
        text: `<p>${showNotesWith("C.S. Lewis")}</p>`,
      });
    });

    it("keeps the Show notes' notes for the next try when the Margin notes fail", async () => {
      const { io, showNotes, marginNotes } = branch({
        answers: [
          answer(
            PASSING,
            { jesters: ["Dan"] },
            [showNotesWith("C.S. Lewis")],
            undefined,
            [{ at: 0, reference: "Ephesians 2:8" }]
          ),
        ],
        // Made up.
        passages: { "Ephesians 2:8": new Error("The ESV API answered 503") },
      });
      await runEpisodeWriter([prophets], io, copy, scheduled);
      expect(marginNotes("ep-3")).toMatchObject({ status: "failed" });
      expect(showNotes("ep-3")).toEqual({
        status: "written",
        text: `<p>${showNotesWith("C.S. Lewis")}</p>`,
      });
    });

    it.each([
      [
        "inside a note",
        `They read <span data-note="book"><a href="${LINK}">The Abolition of Man</a></span> aloud.`,
      ],
      [
        "around a note",
        `They read <a href="${LINK}"><span data-note="book">The Abolition of Man</span></a> aloud.`,
      ],
    ])(
      "fails the Show notes when the Margin notes fail and a kept link is only %s",
      async (_, paragraph) => {
        const { piece, showNotes } = await notesFor([BOOK], {
          showNotes: [paragraph],
          marginNotes: [{ at: 0, reference: "Ephesians 2:8" }],
          // Made up.
          passages: { "Ephesians 2:8": new Error("The ESV API answered 503") },
        });
        expect(piece).toMatchObject({ status: "failed" });
        expect(showNotes("ep-3")).toEqual({
          status: "failed",
          reason: `they lack the link ${LINK}`,
          tries: 1,
        });
      }
    );

    const LINK_ONLY_IN_NOTE = `They read <span data-note="book"><a href="${LINK}" target="_blank" rel="noopener noreferrer">The Abolition of Man</a></span> aloud.`;
    // The only kept link sits inside a note, so the Show notes pass only when
    // the Margin notes the page will have hold that note. This run's do.
    it.each([
      ["missing", undefined, "written"],
      [
        "failed with a try left",
        { status: "failed", reason: "503", tries: 2 },
        "written",
      ],
      ["given up", { status: "failed", reason: "503", tries: 3 }, "failed"],
      ["written without the note", { status: "written", notes: [] }, "failed"],
    ])(
      "holds the Show notes to the Margin notes the page will have: %s",
      async (_, marginNotes, status) => {
        const { io, showNotes } = branch({
          files: { "ep-3.json": JSON.stringify({ marginNotes }) },
          answers: [
            answer(
              PASSING,
              { jesters: ["Dan"] },
              [LINK_ONLY_IN_NOTE],
              undefined,
              [],
              [BOOK]
            ),
          ],
        });
        await runEpisodeWriter([linked], io, copy, scheduled);
        expect(showNotes("ep-3")).toEqual(
          status === "written"
            ? { status, text: `<p>${LINK_ONLY_IN_NOTE}</p>` }
            : { status, reason: `they lack the link ${LINK}`, tries: 1 }
        );
      }
    );

    it("puts a kept note in the Show notes as it's saved, with its link, and takes out one it doesn't keep", async () => {
      const { showNotes } = await notesFor(
        [LEWIS, BOOK, { ...LEWIS, at: 0, name: "Van Til" }],
        {
          showNotes: [
            `Dan recommends <a href="${LINK}">a book</a> <span data-note="book">the abolition of man</span>, and a friend <span data-note="person">C.S. Lewis</span>.`,
            'A Dutchman <span data-note="person">Van Til</span> gets a word.',
          ],
        }
      );
      expect(showNotes("ep-3")).toEqual({
        status: "written",
        text: `<p>Dan recommends <a href="${LINK}" target="_blank" rel="noopener noreferrer">a book</a> <span data-note="book"><a href="${LINK}" target="_blank" rel="noopener noreferrer">The Abolition of Man</a></span>, and a friend <span data-note="person">C.S. Lewis</span>.</p><p>A Dutchman gets a word.</p>`,
      });
    });

    it.each([
      [
        "keeps",
        "So Genesis 1, 26 through 28 walks into a tavern",
        "Genesis 1:26–28",
      ],
      ["takes out", "So Martin Luther walks into a tavern, and Dan", null],
    ])(
      "%s a Scripture note in the Show notes as its Margin note goes, as the ESV writes it",
      async (_, said, kept) => {
        const transcript = TRANSCRIPT.replace(
          "So Martin Luther walks into a tavern, and Dan",
          said
        );
        const { showNotes, piece } = await notesFor([], {
          showNotes: [
            `Dan recommends <a href="${LINK}">a book</a>, then Luther <span data-note="scripture">Genesis 1:26-28</span>.`,
          ],
          marginNotes: [{ at: 0, reference: "Genesis 1:26-28" }],
          passages: {
            "Genesis 1:26-28": {
              reference: "Genesis 1:26–28",
              // Made up in esvLookup's shape (src/worker/adapters.ts).
              html: "<p>Made up words.</p>",
              first: { chapter: 1, verse: 26 },
              last: { chapter: 1, verse: 28 },
            },
          },
          transcript,
        });
        const note =
          kept === null ? "" : ` <span data-note="scripture">${kept}</span>`;
        expect(showNotes("ep-3")).toEqual({
          status: "written",
          text: `<p>Dan recommends <a href="${LINK}" target="_blank" rel="noopener noreferrer">a book</a>, then Luther${note}.</p>`,
        });
        expect(piece).toMatchObject({ notes: kept === null ? [] : [{}] });
      }
    );

    it("takes out a note the Show notes put inside a link, so no link holds another", async () => {
      const { showNotes } = await notesFor([BOOK], {
        showNotes: [
          `Dan recommends <a href="${LINK}">a book <span data-note="book">The Abolition of Man</span></a>.`,
        ],
      });
      expect(showNotes("ep-3")).toEqual({
        status: "written",
        text: `<p>Dan recommends <a href="${LINK}" target="_blank" rel="noopener noreferrer">a book</a>.</p>`,
      });
    });

    it("fails the Show notes when a note in them adds a link the Feed notes don't hold", async () => {
      const { showNotes, piece } = await notesFor([LEWIS], {
        showNotes: [
          `Dan recommends <a href="${LINK}">a book</a>, by a friend <span data-note="person"><a href="https://example.com/lewis">C.S. Lewis</a></span>.`,
        ],
      });
      expect(showNotes("ep-3")).toEqual({
        status: "failed",
        reason: "they add the link https://example.com/lewis",
        tries: 1,
      });
      expect(piece).toMatchObject({ notes: [{ name: "C.S. Lewis" }] });
    });
  });

  describe("the Book cards' guard", () => {
    const ABOLITION = "https://example.com/abolition?ref=dan";
    const ORTHODOXY = "https://example.com/orthodoxy";
    const linked: WritableEpisode = {
      ...prophets,
      feedNotesHtml: `<p>Dan recommends C.S. Lewis's <a href="${ABOLITION}">The Abolition of Man</a>, and <a href="${ORTHODOXY}">Orthodoxy</a> after it. Nobody finished The Everlasting Man.</p>`,
    };

    async function cardsFor(books: unknown[], episode = linked) {
      const written = branch({
        answers: [
          answer(
            PASSING,
            { jesters: ["Dan"] },
            undefined,
            undefined,
            [],
            [],
            books
          ),
        ],
      });
      expect(
        await runEpisodeWriter([episode], written.io, copy, scheduled)
      ).toBe(0);
      return { ...written, piece: written.bookCards("ep-3") };
    }
    const abolition = {
      title: "The Abolition of Man",
      author: "C.S. Lewis",
      link: ABOLITION,
    };

    it("keeps each book the Feed notes link, with the link exactly as given", async () => {
      const { piece, log } = await cardsFor([
        abolition,
        { title: "Orthodoxy", author: null, link: ORTHODOXY },
      ]);
      expect(piece).toEqual({
        status: "written",
        books: [
          {
            title: "The Abolition of Man",
            author: "C.S. Lewis",
            url: ABOLITION,
          },
          { title: "Orthodoxy", url: ORTHODOXY },
        ],
      });
      expect(log.filter((line) => line.includes("Left out"))).toEqual([]);
    });

    it.each([
      [
        "with a link the Feed notes don't hold",
        { ...abolition, link: "https://example.com/abolition" },
        "the Feed notes don't hold its link, https://example.com/abolition",
      ],
      [
        "whose title the Feed notes don't give",
        { ...abolition, title: "The Abolition of Man: A Study Guide" },
        "the Feed notes don't name it",
      ],
      [
        "whose title the Feed notes link elsewhere",
        { ...abolition, link: ORTHODOXY },
        `the Feed notes link it at ${ABOLITION}`,
      ],
      [
        "with no words in its title",
        { ...abolition, title: " " },
        "the Feed notes don't name it",
      ],
    ])("drops one %s, and says so", async (_, book, reason) => {
      const { piece, log } = await cardsFor([book]);
      expect(piece).toEqual({ status: "written", books: [] });
      expect(log).toContain(
        `::notice::Left out the Book card for "${book.title.trim()}" in "Mockery and the Prophets": ${reason}`
      );
    });

    it("drops one naming the Jesters' church", async () => {
      const { piece, log } = await cardsFor(
        [{ title: "Redeemer", author: null, link: ORTHODOXY }],
        {
          ...linked,
          feedNotesHtml: `<p>Read <a href="${ORTHODOXY}">Redeemer</a>.</p>`,
        }
      );
      expect(piece).toEqual({ status: "written", books: [] });
      expect(log).toContain(
        '::notice::Left out the Book card for "Redeemer" in "Mockery and the Prophets": it names "Redeemer"'
      );
    });

    it("gives a link one card", async () => {
      const { piece, log } = await cardsFor([abolition, abolition]);
      expect(piece).toMatchObject({ books: [{ url: ABOLITION }] });
      expect(log).toContain(
        '::notice::Left out the Book card for "The Abolition of Man" in "Mockery and the Prophets": another card has its link'
      );
    });

    it("keeps a book without the author neither source names, and says so", async () => {
      const { piece, log } = await cardsFor([
        { title: "Orthodoxy", author: "G. K. Chesterton", link: ORTHODOXY },
      ]);
      expect(piece).toEqual({
        status: "written",
        books: [{ title: "Orthodoxy", url: ORTHODOXY }],
      });
      expect(log).toContain(
        '::notice::Left G. K. Chesterton off the Book card for "Orthodoxy" in "Mockery and the Prophets": neither the Feed notes nor the Transcript names them'
      );
    });

    it("keeps two authors when the sources name both", async () => {
      const { piece } = await cardsFor([
        {
          title: "Orthodoxy",
          author: "C.S. Lewis and Martin Luther",
          link: ORTHODOXY,
        },
      ]);
      expect(piece).toMatchObject({
        books: [{ author: "C.S. Lewis and Martin Luther" }],
      });
    });

    it("asks for the books behind the Feed notes' links, by exact address", async () => {
      const { asked } = await cardsFor([]);
      expect(asked[0].prompt).toContain("Last, list the books");
      expect(JSON.stringify(asked[0].schema)).toContain('"books"');
    });
  });

  // The fixture's Recaps and Show notes are what tests and previews
  // show, so they keep to the rules published ones do, checked against the
  // fixture's own words.
  it("would pass every Recap and the Show notes the fixture holds", async () => {
    const episodes = (await getEpisodes()).filter((e) => e.opening.byAi);
    expect(episodes.length).toBeGreaterThan(1);
    const notes = await Promise.all(episodes.map(getShowNotes));
    expect(notes.filter(({ byAi }) => byAi)).not.toEqual([]);
    for (const [i, episode] of episodes.entries()) {
      const { io } = branch({
        answers: [
          answer(
            episode.opening.text,
            {},
            notes[i].byAi ? [notes[i].html] : undefined
          ),
        ],
      });
      const spoken = (await getTranscript(episode))?.paragraphs ?? [];
      const vtt = `WEBVTT\n\n00:00.000 --> 00:09.000\n${spoken.map(({ text }) => text).join(" ")}\n`;
      const files: string[] = [];
      const real = {
        ...io,
        transcript: async () => vtt,
        saved: async (fileName: string) =>
          fileName.endsWith(".cleaned.vtt") ? vtt : null,
        save: async (_: string, text: string) => {
          files.push(text);
        },
      };
      const byHand = { ...scheduled, anyAge: true };
      await runEpisodeWriter([episode], real, copy, byHand);
      expect(files.map((text): unknown => JSON.parse(text))).toMatchObject([
        {
          recap: { status: "written", text: episode.opening.text },
          ...(notes[i].byAi && {
            showNotes: expect.objectContaining({
              status: "written",
            }) as unknown,
          }),
        },
      ]);
    }
  });
});
