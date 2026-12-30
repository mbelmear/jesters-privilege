/**
 * @jest-environment node
 */
import { droppedLinks } from "@/content/dropped-links";
import type { CoverFiles } from "@/lib/book-covers";
import { buildRecord, compareRecords } from "@/lib/build-manifest";
import type { Fetch } from "@/lib/download";
import {
  createEpisodeFeed,
  fileSnapshotStore,
  type FeedSourceAdapter,
  type SnapshotStore,
} from "@/lib/episode-feed";
import type { Person } from "@/lib/people";
import type { SpotifyKey } from "@/lib/spotify-lookup";
import { madeUpResponse } from "../../fake-fetch";
import { madeUpPerson as person } from "../../person";

const SHOW = {
  "apple-podcasts":
    "https://podcasts.apple.com/us/podcast/jesters-privilege/id6830338936",
  spotify: "https://open.spotify.com/show/2pLnTqLzW9WCbYkcFkbbGr",
  youtube: "https://www.youtube.com/@jestersprivilege",
};

const CAPTIONED = "https://api.spreaker.com/episode/1";
const SAVED = "https://api.spreaker.com/episode/2";
const UNTRANSCRIBED = "https://api.spreaker.com/episode/3";
const HOST_VTT = "https://transcription.spreaker.com/1.vtt";

function item(guid: string, n: number, transcriptUrl?: string): string {
  return `<item>
<title>Episode ${n}</title>
<description><![CDATA[About Episode ${n}.]]></description>
<guid isPermaLink="false">${guid}</guid>
<pubDate>Thu, 0${n} Oct 2026 12:00:00 +0000</pubDate>
<enclosure url="https://example.com/${n}.mp3" length="1" type="audio/mpeg"/>
<itunes:duration>60</itunes:duration>
<itunes:episode>${n}</itunes:episode>
<itunes:episodeType>full</itunes:episodeType>
${transcriptUrl ? `<podcast:transcript url="${transcriptUrl}" type="text/vtt"/>` : ""}
</item>`;
}

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" version="2.0">
<channel>
<title>Jester's Privilege</title>
<itunes:image href="https://example.com/show.png"/>
${item(CAPTIONED, 1, HOST_VTT)}
${item(SAVED, 2)}
${item(UNTRANSCRIBED, 3)}
</channel>
</rss>`;

const vtt = (words: string) =>
  `WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n${words}\n`;

const APPLE_ANSWER = JSON.stringify({
  results: [
    { wrapperType: "track", kind: "podcast" },
    {
      wrapperType: "podcastEpisode",
      episodeGuid: SAVED,
      trackViewUrl:
        "https://podcasts.apple.com/us/podcast/two/id6830338936?i=2",
    },
  ],
});

const answer = async (body: string, status = 200) =>
  madeUpResponse(body, {
    status,
    statusText: status === 200 ? "OK" : "Not Found",
  }).response();

// A source held in memory: the feed above, the host's Transcript of Episode
// 1, what the transcripts branch holds (the site's own Transcript of Episode
// 2, and `saved`), and Apple listing Episode 2.
function memorySource({
  saved = {},
  ...overrides
}: Partial<FeedSourceAdapter> & {
  saved?: Record<string, string>;
} = {}): FeedSourceAdapter {
  const branch: Record<string, string> = {
    [`${encodeURIComponent(SAVED)}.vtt`]: vtt("Saved by the site"),
    ...saved,
  };
  return {
    address: "https://www.spreaker.com/show/1/episodes/feed",
    feedText: () => Promise.resolve(FEED),
    hostTranscript: (url) =>
      url === HOST_VTT ? answer(vtt("From the host")) : answer("", 404),
    savedFile: (fileName) => Promise.resolve(branch[fileName] ?? null),
    appleLookup: () => answer(APPLE_ANSWER),
    openLibrary: () => Promise.reject(new Error("fetch not expected")),
    ...overrides,
  };
}

// The snapshot file, kept in memory, with a way to put any text in it.
function memoryFiles() {
  const files = new Map<string, string>();
  const store = fileSnapshotStore(".feed-snapshot.json", {
    readFile: (path) => {
      const text = files.get(path);
      return text === undefined
        ? Promise.reject(new Error(`ENOENT: no such file, open '${path}'`))
        : Promise.resolve(text);
    },
    writeFile: (path, text) => {
      files.set(path, text);
      return Promise.resolve();
    },
  });
  return { files, store };
}

const quiet = () => {};

async function snapshotted(
  source: FeedSourceAdapter = memorySource(),
  store: SnapshotStore = memoryFiles().store
) {
  const feed = createEpisodeFeed(source, store, {
    listen: SHOW,
    droppedLinks,
    people: [],
    warn: quiet,
  });
  await store.write(await feed.lookUp({ warn: quiet }));
  // A fresh instance, as each of Next's workers is.
  return createEpisodeFeed(source, store, {
    listen: SHOW,
    droppedLinks,
    people: [],
    warn: quiet,
  });
}

describe("createEpisodeFeed", () => {
  it("reads back from the snapshot the Episodes the source had, newest first", async () => {
    const feed = await snapshotted();
    expect((await feed.episodes()).map(({ guid }) => guid)).toEqual([
      UNTRANSCRIBED,
      SAVED,
      CAPTIONED,
    ]);
  });

  it("reads back each Episode's Transcript: the host's, the site's own, or none", async () => {
    const feed = await snapshotted();
    const [untranscribed, saved, captioned] = await feed.episodes();
    expect(await feed.transcript(captioned)).toEqual({
      paragraphs: [{ startSeconds: 0, text: "From the host" }],
      cleaned: false,
      chapters: [],
      notes: [],
    });
    expect(await feed.transcript(saved)).toEqual({
      paragraphs: [{ startSeconds: 0, text: "Saved by the site" }],
      cleaned: false,
      chapters: [],
      notes: [],
    });
    expect(await feed.transcript(untranscribed)).toBeNull();
  });

  describe("an Episode's cleaned Transcript", () => {
    const cleaned = (guid: string, text: string) => ({
      [`${encodeURIComponent(guid)}.cleaned.vtt`]: text,
    });
    const shown = async (saved: Record<string, string>) => {
      const warn = jest.fn<void, [string]>();
      const source = memorySource({ saved });
      const { store } = memoryFiles();
      const feed = createEpisodeFeed(source, store, {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn,
      });
      await store.write(await feed.lookUp());
      const [, second, first] = await feed.episodes();
      return {
        first: await feed.transcript(first),
        second: await feed.transcript(second),
        log: warn.mock.calls
          .map(([message]) => message)
          .filter((message) => /uncleaned/.test(message)),
      };
    };
    const raw = {
      paragraphs: [{ startSeconds: 0, text: "Saved by the site" }],
      cleaned: false,
      chapters: [],
      notes: [],
    };

    it("is shown in place of the raw one, the host's included", async () => {
      const { first, second, log } = await shown({
        ...cleaned(CAPTIONED, vtt("From the host, cleaned.")),
        ...cleaned(SAVED, vtt("Saved by the site, cleaned.")),
      });
      expect(first).toEqual({
        paragraphs: [{ startSeconds: 0, text: "From the host, cleaned." }],
        cleaned: true,
        chapters: [],
        notes: [],
      });
      expect(second).toEqual({
        paragraphs: [{ startSeconds: 0, text: "Saved by the site, cleaned." }],
        cleaned: true,
        chapters: [],
        notes: [],
      });
      expect(log).toEqual([]);
    });

    it("fails the build when it's invalid, naming the file and the Episode", async () => {
      await expect(shown(cleaned(SAVED, "So Stańczyk"))).rejects.toThrow(
        `Episode "Episode 2" can't use its saved file ${encodeURIComponent(SAVED)}.cleaned.vtt: Transcript isn't WebVTT: it doesn't start with WEBVTT`
      );
    });

    // The cleaned one is shown, but a broken file is a slip to mend.
    it("doesn't hide an invalid raw one, which fails the build too", async () => {
      const saved = {
        ...cleaned(SAVED, vtt("Saved by the site, cleaned.")),
        [`${encodeURIComponent(SAVED)}.vtt`]: "So Stańczyk",
      };
      await expect(shown(saved)).rejects.toThrow(
        `Episode "Episode 2" can't use its saved file ${encodeURIComponent(SAVED)}.vtt: Transcript isn't WebVTT`
      );
    });

    it("gives way to the raw one when the cleanup failed, and the log says why", async () => {
      const pieces = {
        transcript: { status: "failed", reason: "it has 2 cues, not 3" },
      };
      const { second, log } = await shown({
        [`${encodeURIComponent(SAVED)}.json`]: JSON.stringify(pieces),
      });
      expect(second).toEqual(raw);
      expect(log).toEqual([
        'Episode "Episode 2" shows its Transcript uncleaned, as the cleanup failed: it has 2 cues, not 3',
      ]);
    });

    it("is shown when a Jester saved one by hand after the cleanup failed", async () => {
      const pieces = {
        transcript: { status: "failed", reason: "it has 2 cues, not 3" },
      };
      const { second, log } = await shown({
        [`${encodeURIComponent(SAVED)}.json`]: JSON.stringify(pieces),
        ...cleaned(SAVED, vtt("By hand.")),
      });
      expect(second?.cleaned).toBe(true);
      expect(log).toEqual([]);
    });
  });

  describe("each Episode's opening", () => {
    const pieces = (guid: string, text: string) => ({
      [`${encodeURIComponent(guid)}.json`]: text,
    });
    const showNotes = { status: "written", text: "<p>Notes.</p>" };
    const chapters = { status: "failed", reason: "there are 21, more than 20" };
    const marginNotes = { status: "written", notes: [] };
    const bookCards = { status: "written", books: [] };
    const written = (text: string) =>
      JSON.stringify({
        recap: { status: "written", text },
        showNotes,
        chapters,
        marginNotes,
        bookCards,
      });
    const failed = JSON.stringify({
      recap: { status: "failed", reason: "it has 1 sentence, not 2 or 3" },
      showNotes,
      chapters,
      marginNotes,
      bookCards,
    });
    const openings = async (saved: Record<string, string>) => {
      const feed = await snapshotted(memorySource({ saved }));
      return (await feed.episodes()).map(({ opening }) => opening);
    };
    const logOf = async (saved: Record<string, string>) => {
      const warn = jest.fn<void, [string]>();
      const source = memorySource({ saved });
      const feed = createEpisodeFeed(source, memoryFiles().store, {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn: quiet,
      });
      const snapshot = await feed.lookUp({ warn });
      const log = warn.mock.calls.map(([message]) => message);
      return {
        snapshot,
        log: log.filter((m) =>
          /Recap|Show notes|(?:Chapters|Margin notes|Book cards) saved|AI-written/.test(
            m
          )
        ),
      };
    };
    const all = {
      ...pieces(CAPTIONED, written("One. Two.")),
      ...pieces(SAVED, written("Three. Four.")),
      ...pieces(UNTRANSCRIBED, written("Five. Six.")),
    };

    it("is its Recap, or the Feed notes' excerpt with none saved or a failed one", async () => {
      expect(
        await openings({
          ...pieces(CAPTIONED, written("One. Two.")),
          ...pieces(SAVED, failed),
        })
      ).toEqual([
        { text: "About Episode 3.", byAi: false },
        { text: "About Episode 2.", byAi: false },
        { text: "One. Two.", byAi: true },
      ]);
    });

    it("puts a hand-edited Recap on one line", async () => {
      const [, , captioned] = await openings(
        pieces(CAPTIONED, written(" One.\n Two. "))
      );
      expect(captioned).toEqual({ text: "One. Two.", byAi: true });
    });

    it("comes from the snapshot, which carries each Episode's saved pieces, failed ones included", async () => {
      const { snapshot } = await logOf({
        ...pieces(CAPTIONED, written("One. Two.")),
        ...pieces(SAVED, failed),
      });
      expect([...snapshot.pieces]).toEqual([
        [
          SAVED,
          {
            recap: {
              status: "failed",
              reason: "it has 1 sentence, not 2 or 3",
              tries: 1,
            },
            showNotes,
            chapters: { ...chapters, tries: 1 },
            marginNotes,
            bookCards,
          },
        ],
        [
          CAPTIONED,
          {
            recap: { status: "written", text: "One. Two." },
            showNotes,
            chapters: { ...chapters, tries: 1 },
            marginNotes,
            bookCards,
          },
        ],
      ]);
    });

    it("is logged only where a Recap is missing: those with none saved in one line", async () => {
      expect((await logOf(all)).log).toEqual([]);
      expect((await logOf({})).log).toEqual([
        'No Recap saved yet, so these open with their Feed notes: "Episode 3", "Episode 2", "Episode 1"',
        'No Show notes saved yet, so these show their Feed notes: "Episode 3", "Episode 2", "Episode 1"',
        'No Chapters saved yet, so these have none: "Episode 3", "Episode 2", "Episode 1"',
        'No Margin notes saved yet, so these have none: "Episode 3", "Episode 2", "Episode 1"',
        'No Book cards saved yet, so these have none: "Episode 3", "Episode 2", "Episode 1"',
      ]);
      expect((await logOf({ ...all, ...pieces(SAVED, failed) })).log).toEqual([
        'Episode "Episode 2" left without its Recap, which failed: it has 1 sentence, not 2 or 3',
      ]);
    });

    it.each([
      ["isn't JSON", "{"],
      ['must hold a "recap" or "showNotes"', "[]"],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({ recap: { status: "written" } }),
      ],
      ['must hold a "recap" or "showNotes"', written("  ")],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({ recap: { status: "failed" } }),
      ],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({ recap: { status: "new" } }),
      ],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({ chapters: { status: "written", text: "One" } }),
      ],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({
          chapters: { status: "written", chapters: [{ title: "One" }] },
        }),
      ],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({
          marginNotes: {
            status: "written",
            notes: [{ kind: "book", startSeconds: 1, reference: "Jude 3" }],
          },
        }),
      ],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({ marginNotes: { status: "written" } }),
      ],
      [
        'must hold a "recap" or "showNotes"',
        JSON.stringify({
          bookCards: { status: "written", books: [{ title: "Orthodoxy" }] },
        }),
      ],
    ])(
      "fails the build, naming the Episode and file, when the saved file %s: %s",
      async (problem, text) => {
        const file = `${encodeURIComponent(SAVED)}.json`;
        await expect(logOf({ ...all, ...pieces(SAVED, text) })).rejects.toThrow(
          `Episode "Episode 2" can't use its saved file ${file}: ${file} ${problem}`
        );
      }
    );

    it.each([
      [
        "beside good pieces",
        { ...JSON.parse(written("One. Two.")), shownotes: "SECRET" },
        'holds "shownotes", which names no piece',
      ],
      ["alone", { recpa: {} }, 'holds "recpa", which names no piece'],
      [
        "more than once",
        { recpa: {}, recap: "SECRET", "Show\nnotes": {} },
        'holds "recpa" and "Show\\nnotes", which name no piece',
      ],
      [
        "that every object inherits",
        { constructor: {} },
        'holds "constructor", which names no piece',
      ],
    ])(
      "fails the build, naming the Episode, the file and the key but no value, when a key is misspelt %s",
      async (_, held, problem) => {
        const file = `${encodeURIComponent(SAVED)}.json`;
        const saved = { ...all, ...pieces(SAVED, JSON.stringify(held)) };
        await expect(logOf(saved)).rejects.toThrow(
          new Error(
            `Episode "Episode 2" can't use its saved file ${file}: ${file} ${problem}: the pieces are "transcript", "recap", "showNotes", "chapters", "marginNotes" and "bookCards"`
          )
        );
      }
    );

    it.each([{ status: "written", text: "So Stańczyk" }, { status: "failed" }])(
      "takes only a failed Transcript with its reason: %j",
      async (piece) => {
        const text = JSON.stringify({
          transcript: piece,
          recap: { status: "written", text: "Three. Four." },
        });
        await expect(logOf({ ...all, ...pieces(SAVED, text) })).rejects.toThrow(
          `${encodeURIComponent(SAVED)}.json may hold only a failed "transcript", with a "reason": a cleaned one is a file of its own`
        );
      }
    );

    it("is the excerpt, named in the log, when only the Transcript's failure is saved", async () => {
      const text = JSON.stringify({
        transcript: { status: "failed", reason: "it has 2 cues, not 3" },
      });
      const saved = { ...all, ...pieces(SAVED, text) };
      expect((await openings(saved))[1].byAi).toBe(false);
      expect((await logOf(saved)).log).toEqual([
        'No Recap saved yet, so these open with their Feed notes: "Episode 2"',
        'No Show notes saved yet, so these show their Feed notes: "Episode 2"',
        'No Chapters saved yet, so these have none: "Episode 2"',
        'No Margin notes saved yet, so these have none: "Episode 2"',
        'No Book cards saved yet, so these have none: "Episode 2"',
      ]);
    });

    it.each(["vtt", "cleaned.vtt", "json"])(
      "fails the build, naming the Episode and file, when a saved .%s can't be read",
      async (kind) => {
        const file = `${encodeURIComponent(UNTRANSCRIBED)}.${kind}`;
        const source = memorySource({
          savedFile: async (fileName) => {
            if (fileName === file) throw new Error("no copy of it");
            return null;
          },
        });
        await expect(snapshotted(source)).rejects.toThrow(
          `Episode "Episode 3" can't use its saved file ${file}: no copy of it`
        );
      }
    );
  });

  describe("each Episode's Show notes", () => {
    const FOOTER =
      "Have questions, comments, criticisms, or topic ideas? Head over to the website below and let us know your thoughts!\u00a0<br /><br />" +
      '<a href="https://jestersprivilegepodcast.com">https://jestersprivilegepodcast.com</a><br /><br />' +
      "Follow us on...<br />" +
      '<b><a href="https://www.instagram.com/jestersprivilegepod/">Instagram</a></b><br />' +
      '<b><a href="https://www.tiktok.com/@jestersprivilegepod">TikTok</a></b><br />' +
      '<b><a href="https://youtube.com/channel/UC6oBtJOwPJferkFMSgjNDvw/">YouTube</a></b><br />';
    const SAFE = 'target="_blank" rel="noopener noreferrer"';
    const BOOK = "https://www.amazon.com/dp/B0C9N1DB9N?a=b&amp;ref=clp_hp_h_pc";
    const SOCIAL = '<a href="https://www.instagram.com/jestersprivilegepod/">';
    const showNotes = async (feedNotes: string, piece?: unknown) => {
      const source = memorySource({
        feedText: () =>
          Promise.resolve(FEED.replace("About Episode 2.", feedNotes)),
        saved: piece
          ? {
              [`${encodeURIComponent(SAVED)}.json`]: JSON.stringify({
                showNotes: piece,
              }),
            }
          : {},
      });
      return (await snapshotted(source)).showNotes({ guid: SAVED });
    };

    it("are the AI's where they're saved, cut to simple formatting with links that open safely", async () => {
      expect(
        await showNotes("About it.", {
          status: "written",
          text: `<p onclick="x()">A <em>book</em>: <a href="${BOOK}">Frame</a>.</p><script>alert(1)</script><p><a href="javascript:x()">No</a></p>`,
        })
      ).toEqual({
        html: `<p>A <em>book</em>: <a href="${BOOK}" ${SAFE}>Frame</a>.</p><p><a>No</a></p>`,
        byAi: true,
        notes: [],
      });
    });

    it("keep only a Margin note's own markup, a span saying its kind", async () => {
      expect(
        await showNotes("About it.", {
          status: "written",
          text: '<p>A <span class="x" data-note="psalm" style="color:red">gloss</span>, <span data-shown-note="0">a slip</span> and <span data-note="person" onclick="x()"><img src="x" />Him</span>.</p>',
        })
      ).toEqual({
        html: "<p>A gloss, a slip and.</p>",
        byAi: true,
        notes: [],
      });
    });

    it.each([
      ["none are saved", undefined],
      ["they failed", { status: "failed", reason: "it has no words" }],
    ])("are the Feed notes when %s", async (_, piece) => {
      expect(await showNotes("<p>About it.</p>", piece)).toEqual({
        html: "<p>About it.</p>",
        byAi: false,
        notes: [],
      });
    });

    it.each([
      [
        "the footer, keeping the rest",
        `One &amp; <em>two</em>.<br /><br /><b><a href="${BOOK}">Frame</a></b><br /><br />${FOOTER}`,
        `One &amp; <em>two</em>.<br /><br /><b><a href="${BOOK}" ${SAFE}>Frame</a></b>`,
      ],
      [
        "a dropped link's line between others",
        `One.<br /><br /><b>${SOCIAL}Follow us.</a></b><br /><br />Two.`,
        "One.<br /><br />Two.",
      ],
      [
        "dropped links that share a line",
        `One.<br />${SOCIAL}Us</a> | ${SOCIAL}Us again</a><br />Two.`,
        "One.<br />Two.",
      ],
      [
        "a dropped link's paragraph and list item",
        `<p>One.</p><p>${SOCIAL}Us</a></p><ul><li>Two</li><li>${SOCIAL}Us</a></li></ul>`,
        "<p>One.</p><ul><li>Two</li></ul>",
      ],
      [
        "a list of only dropped links, and the last line",
        `One.<ul><li>${SOCIAL}Us</a></li></ul>Two.<br /><br />${SOCIAL}Us</a>`,
        "One.Two.",
      ],
      [
        "a dropped link in a sentence, but not its words",
        `Find us on ${SOCIAL}<b>Instagram</b></a> or <a href="${BOOK}">read</a>.`,
        `Find us on <b>Instagram</b> or <a href="${BOOK}" ${SAFE}>read</a>.`,
      ],
      [
        "a dropped link, leaving nothing of only blanks",
        `<p> </p><p>${SOCIAL}Us</a></p>`,
        "",
      ],
      [
        "a dropped link, keeping a link of no letters beside it",
        `One.<br /><a href="${BOOK}">📖</a> ${SOCIAL}Us</a>`,
        `One.<br /><a href="${BOOK}" ${SAFE}>📖</a> Us`,
      ],
    ])("fall back without %s", async (_, feedNotes, html) => {
      expect(await showNotes(feedNotes)).toEqual({
        html,
        byAi: false,
        notes: [],
      });
    });

    it("leave Feed notes with nothing to drop as they are", async () => {
      const spaced = "One.<br /><br /><br /><br />Two.<p></p>";
      expect((await showNotes(spaced)).html).toBe(spaced);
    });

    it("are named in the log, with why, when they failed", async () => {
      const warn = jest.fn<void, [string]>();
      const source = memorySource({
        saved: {
          [`${encodeURIComponent(SAVED)}.json`]: JSON.stringify({
            showNotes: { status: "failed", reason: "they have no words" },
          }),
        },
      });
      const feed = createEpisodeFeed(source, memoryFiles().store, {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn,
      });
      await feed.lookUp();
      expect(warn).toHaveBeenCalledWith(
        'Episode "Episode 2" left without its Show notes, which failed: they have no words'
      );
    });

    it("fail for an Episode the feed doesn't have", async () => {
      await expect(
        (await snapshotted()).showNotes({ guid: "nope" })
      ).rejects.toThrow('The feed has no Episode with guid "nope"');
    });
  });

  it("names the American spellings in what AI wrote, and shows it as it is", async () => {
    const file = encodeURIComponent(SAVED);
    const warn = jest.fn<void, [string]>();
    const { store } = memoryFiles();
    const text =
      '<p>Dan honors <span data-note="book">Center Stage</span>.</p><p>Two.</p><p>Three.</p>';
    const source = memorySource({
      saved: {
        [`${file}.vtt`]: "WEBVTT\n\n00:00.500 --> 00:01.500\nOne.",
        [`${file}.json`]: JSON.stringify({
          recap: { status: "written", text: "A neighbor laughs. So do we." },
          showNotes: { status: "written", text },
          chapters: {
            status: "written",
            chapters: [{ startSeconds: 0.5, title: "A question of color" }],
          },
        }),
      },
    });
    const feed = createEpisodeFeed(source, store, {
      listen: SHOW,
      droppedLinks,
      people: [],
      warn,
    });
    await store.write(await feed.lookUp());
    expect(warn).toHaveBeenCalledWith(
      'Episode "Episode 2" has American spellings in its AI-written pieces: neighbor (neighbour), honors (honours), color (colour)'
    );
    const { html } = await feed.showNotes({ guid: SAVED });
    expect(html).toContain("Dan honors");
  });

  describe("each Episode's Chapters", () => {
    // Five short cues, which make one paragraph without any Chapters.
    const FIVE = [
      "WEBVTT",
      ...["One.", "Two.", "Three.", "Four.", "Five."].map(
        (word, i) => `00:0${i}.500 --> 00:0${i + 1}.500\n${word}`
      ),
    ].join("\n\n");
    const CHAPTERS = [
      { startSeconds: 0.5, title: "The start" },
      { startSeconds: 1.5, title: "The middle" },
      { startSeconds: 3.5, title: "The turn" },
      { startSeconds: 4.5, title: "The end" },
    ];
    const shown = async (chapters?: unknown, transcript = FIVE) => {
      const file = encodeURIComponent(SAVED);
      const warn = jest.fn<void, [string]>();
      const { store } = memoryFiles();
      const source = memorySource({
        saved: {
          [`${file}.vtt`]: transcript,
          ...(chapters !== undefined && {
            [`${file}.json`]: JSON.stringify({ chapters }),
          }),
        },
      });
      const feed = createEpisodeFeed(source, store, {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn,
      });
      await store.write(await feed.lookUp());
      return {
        transcript: await feed.transcript({ guid: SAVED }),
        log: warn.mock.calls
          .map(([message]) => message)
          .filter((message) => /"Episode 2".*Chapters/.test(message)),
      };
    };
    const whole = {
      paragraphs: [{ startSeconds: 0.5, text: "One. Two. Three. Four. Five." }],
      cleaned: false,
      chapters: [],
      notes: [],
    };

    it("come with its Transcript, which starts a paragraph at each", async () => {
      const { transcript, log } = await shown({
        status: "written",
        chapters: CHAPTERS,
      });
      expect(transcript).toEqual({
        paragraphs: [
          { startSeconds: 0.5, text: "One." },
          { startSeconds: 1.5, text: "Two. Three." },
          { startSeconds: 3.5, text: "Four." },
          { startSeconds: 4.5, text: "Five." },
        ],
        cleaned: false,
        chapters: CHAPTERS,
        notes: [],
      });
      expect(log).toEqual([]);
    });

    it("head one paragraph each, even where two cues start together", async () => {
      const { transcript } = await shown(
        { status: "written", chapters: CHAPTERS },
        FIVE.replace("00:02.500 -->", "00:01.500 -->")
      );
      expect(transcript?.paragraphs.map((p) => p.startSeconds)).toEqual([
        0.5, 1.5, 3.5, 4.5,
      ]);
    });

    it.each([0, 1, 2])("may be as few as %i", async (count) => {
      const chapters = CHAPTERS.slice(0, count);
      const { transcript, log } = await shown({ status: "written", chapters });
      expect(transcript?.chapters).toEqual(chapters);
      expect(log).toEqual([]);
    });

    it("are none, leaving the Transcript as it was, when none are saved", async () => {
      expect((await shown()).transcript).toEqual(whole);
    });

    it("are none when they failed, and the log says why", async () => {
      const { transcript, log } = await shown({
        status: "failed",
        reason: "there are 21, more than 20",
      });
      expect(transcript).toEqual(whole);
      expect(log).toEqual([
        'Episode "Episode 2" left without its Chapters, which failed: there are 21, more than 20',
      ]);
    });

    it("are none when an edit leaves one off the Transcript's cue times, and the log says why", async () => {
      const [first, ...rest] = CHAPTERS;
      const { transcript, log } = await shown({
        status: "written",
        chapters: [{ ...first, startSeconds: 1 }, ...rest],
      });
      expect(transcript).toEqual(whole);
      expect(log).toEqual([
        'Episode "Episode 2" left without its Chapters, which don\'t fit its Transcript: no cue starts at 1 seconds, where "The start" does',
      ]);
    });
  });

  describe("each Episode's Margin notes", () => {
    const TWO =
      "WEBVTT\n\n00:00.500 --> 00:01.500\nOne.\n\n00:01.500 --> 00:02.500\nTwo.";
    const note = (startSeconds: number, reference: string) => ({
      kind: "scripture",
      startSeconds,
      reference,
    });
    const shown = async (
      marginNotes: unknown,
      showNotes?: string,
      people: Person[] = []
    ) => {
      const file = encodeURIComponent(SAVED);
      const warn = jest.fn<void, [string]>();
      const { store } = memoryFiles();
      const source = memorySource({
        saved: {
          [`${file}.vtt`]: TWO,
          [`${file}.json`]: JSON.stringify({
            marginNotes,
            ...(showNotes && {
              showNotes: { status: "written", text: showNotes },
            }),
          }),
        },
      });
      const feed = createEpisodeFeed(source, store, {
        listen: SHOW,
        droppedLinks,
        people,
        warn,
      });
      await store.write(await feed.lookUp());
      return {
        notes: (await feed.transcript({ guid: SAVED }))?.notes,
        showNotes: await feed.showNotes({ guid: SAVED }),
        log: warn.mock.calls
          .map(([message]) => message)
          .filter((message) => /"Episode 2".*Margin note/.test(message)),
        cardless: warn.mock.calls
          .map(([message]) => message)
          .filter((message) => /"Episode 2".*Person card/.test(message)),
      };
    };

    it("shows a book by its name alone, whether or not its author was saved", async () => {
      const book = { kind: "book", startSeconds: 0.5, name: "Love Wins" };
      const old = await shown({ status: "written", notes: [book] });
      const now = await shown({
        status: "written",
        notes: [{ ...book, author: "Rob Bell" }],
      });
      expect(old.notes).toEqual([{ ...book, url: null }]);
      expect(now.notes).toEqual(old.notes);
    });

    it("refuses a file that gives a person an author", async () => {
      await expect(
        shown({
          status: "written",
          notes: [
            { kind: "person", startSeconds: 0.5, name: "Plato", author: "Me" },
          ],
        })
      ).rejects.toThrow('must hold a "recap"');
    });

    it("come with its Transcript, each with its passage's page on esv.org", async () => {
      const { notes, log } = await shown({
        status: "written",
        notes: [note(1.5, "Ephesians 2:8–9"), note(0.5, "Jude 3")],
      });
      expect(notes).toEqual([
        {
          kind: "scripture",
          startSeconds: 0.5,
          reference: "Jude 3",
          url: "https://www.esv.org/Jude+3/",
        },
        {
          kind: "scripture",
          startSeconds: 1.5,
          reference: "Ephesians 2:8–9",
          url: "https://www.esv.org/Ephesians+2:8-9/",
        },
      ]);
      expect(log).toEqual([]);
    });

    const VAN_TIL = { kind: "person", startSeconds: 0.5, name: "Van Til" };

    it("are placed in the Show notes where those repeat them, each as the Transcript's note", async () => {
      const { showNotes, log } = await shown(
        { status: "written", notes: [note(1.5, "Ephesians 2:8–9"), VAN_TIL] },
        '<p>Grace <span data-note="scripture">Ephesians 2:8-9</span> meets <span data-note="person">van til</span>.</p>'
      );
      expect(showNotes).toEqual({
        html: '<p>Grace <span data-shown-note="0"></span> meets <span data-shown-note="1"></span>.</p>',
        byAi: true,
        notes: [
          {
            kind: "scripture",
            startSeconds: 1.5,
            reference: "Ephesians 2:8–9",
            url: "https://www.esv.org/Ephesians+2:8-9/",
          },
          { ...VAN_TIL, url: null },
        ],
      });
      expect(log).toEqual([]);
    });

    it("leave out of the Show notes one inside a link, and the log says so", async () => {
      const { showNotes, log } = await shown(
        { status: "written", notes: [VAN_TIL] },
        '<p>Read <a href="https://example.com/x">him <span data-note="person">Van Til</span></a>.</p>'
      );
      expect(showNotes.notes).toEqual([]);
      expect(log).toEqual([
        'Episode "Episode 2" left without its Show notes\' Margin note on Van Til: it sits in a link',
      ]);
    });

    it("leave out of the Show notes one the Transcript lacks, and the log says so", async () => {
      const { showNotes, log } = await shown(
        { status: "written", notes: [VAN_TIL] },
        '<p>Not <span data-note="person">Calvin</span> but <span data-note="book">Van Til</span>.</p>'
      );
      expect(showNotes).toEqual({
        html: "<p>Not but.</p>",
        byAi: true,
        notes: [],
      });
      expect(log).toEqual([
        'Episode "Episode 2" left without its Show notes\' Margin note on Calvin: its Transcript has no such note',
        'Episode "Episode 2" left without its Show notes\' Margin note on Van Til: its Transcript has no such note',
      ]);
    });

    const CORNELIUS = person("Cornelius Van Til", ["Van Til"]);
    const CARD = {
      name: "Cornelius Van Til",
      years: null,
      about: { text: ["About Cornelius Van Til."], draft: true },
    };

    it("come with a person's card, in the Transcript and the Show notes, without what only the build reads", async () => {
      const { notes, showNotes, cardless } = await shown(
        { status: "written", notes: [VAN_TIL] },
        '<p>A Dutchman <span data-note="person">Van Til</span>.</p>',
        [CORNELIUS]
      );
      expect(notes).toEqual([{ ...VAN_TIL, url: null, card: CARD }]);
      expect(showNotes.notes).toEqual(notes);
      expect(cardless).toEqual([]);
    });

    it("give a card to no book, nor to a name only the Transcript says", async () => {
      const { notes, cardless } = await shown(
        {
          status: "written",
          notes: [{ kind: "book", startSeconds: 0.5, name: "Van Til" }],
        },
        undefined,
        [CORNELIUS, person("One", [])]
      );
      expect(notes).toEqual([
        { kind: "book", startSeconds: 0.5, name: "Van Til", url: null },
      ]);
      expect(cardless).toEqual([]);
    });

    it("stay plain names where no one card fits, and the log names each once", async () => {
      const at = (startSeconds: number, name: string) => ({
        kind: "person",
        startSeconds,
        name,
      });
      const { notes, cardless } = await shown(
        {
          status: "written",
          notes: [
            at(0.5, "Begg"),
            at(1.5, "Begg"),
            at(0.5, "Edwards"),
            at(0.5, "Calvin"),
          ],
        },
        undefined,
        [
          person("Jonathan Edwards", ["Edwards"]),
          person("Douglas Edwards", ["Edwards"]),
          person(
            "John Calvin",
            ["Calvin"],
            [{ name: "Calvin", episode: SAVED }]
          ),
        ]
      );
      expect(notes?.filter((note) => "card" in note)).toEqual([]);
      expect(cardless).toEqual([
        'Episode "Episode 2" names people without a Person card: Begg (no entry in src/content/people.ts), Edwards (it fits both Jonathan Edwards and Douglas Edwards)',
      ]);
    });

    it("come with a book or person's link, or null for none", async () => {
      const { notes } = await shown({
        status: "written",
        notes: [
          { kind: "person", startSeconds: 0.5, name: "Van Til" },
          {
            kind: "book",
            startSeconds: 0.5,
            name: "Christian Apologetics",
            url: "https://example.com/apologetics",
          },
        ],
      });
      expect(notes).toEqual([
        { kind: "person", startSeconds: 0.5, name: "Van Til", url: null },
        {
          kind: "book",
          startSeconds: 0.5,
          name: "Christian Apologetics",
          url: "https://example.com/apologetics",
        },
      ]);
    });

    it("are none when they failed, and the log says why", async () => {
      const { notes, log } = await shown({
        status: "failed",
        reason: "the ESV API couldn't check them: 503",
      });
      expect(notes).toEqual([]);
      expect(log).toEqual([
        'Episode "Episode 2" left without its Margin notes, which failed: the ESV API couldn\'t check them: 503',
      ]);
    });

    it.each<
      [
        {
          kind: string;
          startSeconds: number;
          reference?: string;
          name?: string;
          url?: string;
        },
        string,
      ]
    >([
      [note(1, "Jude 3"), "no cue starts at 1 seconds"],
      [note(0.5, "John 3:16a"), "the passage route can't take it"],
      [
        { kind: "person", startSeconds: 1, name: "Van Til" },
        "no cue starts at 1 seconds",
      ],
      [
        {
          kind: "book",
          startSeconds: 0.5,
          name: "Institutes",
          url: "javascript:alert(1)",
        },
        "its link, javascript:alert(1), isn't a web address",
      ],
    ])(
      "leave out one an edit broke, and the log says why: %j",
      async (broken, reason) => {
        const { notes, log } = await shown({
          status: "written",
          notes: [broken, note(1.5, "Jude 3")],
        });
        expect(notes).toEqual([
          {
            kind: "scripture",
            startSeconds: 1.5,
            reference: "Jude 3",
            url: "https://www.esv.org/Jude+3/",
          },
        ]);
        expect(log).toEqual([
          `Episode "Episode 2" left without its Margin note on ${broken.reference ?? broken.name}: ${reason}`,
        ]);
      }
    );

    it("show one note once, where an edit doubled it, and the log says so", async () => {
      const { notes, log } = await shown({
        status: "written",
        notes: [note(0.5, "Jude 3"), note(0.5, "Jude 3")],
      });
      expect(notes).toHaveLength(1);
      expect(log).toEqual([
        'Episode "Episode 2" left without its Margin note on Jude 3: it repeats a note on the same cue',
      ]);
    });
  });

  describe("each Episode's Book cards", () => {
    const ORTHODOXY = {
      title: "Orthodoxy",
      author: "G. K. Chesterton",
      url: "https://example.com/orthodoxy?ref=dan",
    };
    const NAMELESS = { title: "A Pamphlet", url: "https://example.org/" };

    // Episode 2 with `bookCards` saved, as a build that saves covers shows
    // it, or, with `files` null, as the feed check looks it up.
    async function shown(
      bookCards: unknown,
      files: CoverFiles | null = {
        overrides: async () => [],
        readOverride: async () => new Uint8Array(),
        save: async (name) => ({
          src: `/covers/${name}.webp`,
          width: 200,
          height: 300,
        }),
      }
    ) {
      const asked: string[] = [];
      const source = memorySource({
        saved: {
          [`${encodeURIComponent(SAVED)}.json`]: JSON.stringify({ bookCards }),
        },
        // Made up, in the shape Open Library's search answers; the cover's
        // request gets it too, as this `save` never reads the image.
        openLibrary: async (url) => {
          asked.push(url);
          return Response.json({
            docs: [
              {
                title: "Orthodoxy",
                author_name: ["Gilbert Keith Chesterton"],
                cover_i: 1,
              },
            ],
          });
        },
      });
      const { store } = memoryFiles();
      const feed = createEpisodeFeed(source, store, {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn: quiet,
      });
      const warn = jest.fn<void, [string]>();
      await store.write(
        await feed.lookUp({ warn, ...(files && { covers: files }) })
      );
      return {
        books: await feed.bookCards({ guid: SAVED }),
        none: await feed.bookCards({ guid: CAPTIONED }),
        asked,
        log: warn.mock.calls
          .map(([message]) => message)
          .filter((m) => /Book card for|Book cards, /.test(m)),
      };
    }

    it("carry each book with the Jesters' link, and the cover the build saved", async () => {
      const { books, none, log } = await shown({
        status: "written",
        // A hand edit may write no author as null, as the model does.
        books: [ORTHODOXY, { ...NAMELESS, author: null }],
      });
      expect(books).toEqual([
        {
          ...ORTHODOXY,
          cover: {
            src: "/covers/example-com-orthodoxy-ref-dan.webp",
            width: 200,
            height: 300,
            fromOpenLibrary: true,
          },
        },
        { ...NAMELESS, author: null, cover: null },
      ]);
      expect(none).toEqual([]);
      expect(log).toEqual([]);
    });

    it("ask for no cover where none is saved, as in the feed check", async () => {
      const { books, asked } = await shown(
        { status: "written", books: [ORTHODOXY] },
        null
      );
      expect(asked).toEqual([]);
      expect(books).toEqual([{ ...ORTHODOXY, cover: null }]);
    });

    it("are none when marked failed, and the log says why", async () => {
      const { books, log } = await shown({
        status: "failed",
        reason: "by hand",
      });
      expect(books).toEqual([]);
      expect(log).toEqual([
        'Episode "Episode 2" left without its Book cards, which failed: by hand',
      ]);
    });

    it("leave out a hand edit's link that isn't a web address, or that another card has, and the log says so", async () => {
      const { books, log } = await shown({
        status: "written",
        books: [
          ORTHODOXY,
          { title: "Again", url: ORTHODOXY.url },
          { title: "Sneaky", url: "javascript:alert(1)" },
        ],
      });
      expect(books.map(({ title }) => title)).toEqual(["Orthodoxy"]);
      expect(log).toEqual([
        'Episode "Episode 2" left without its Book card for "Again": another card has its link',
        'Episode "Episode 2" left without its Book card for "Sneaky": its link, javascript:alert(1), isn\'t a web address',
      ]);
    });
  });

  it("reads back each Episode's Listen links from the apps' lookups", async () => {
    const feed = await snapshotted();
    const [, saved, captioned] = await feed.episodes();
    expect(await feed.listenLinks(saved)).toEqual([
      {
        app: "apple-podcasts",
        href: "https://podcasts.apple.com/us/podcast/two/id6830338936?i=2",
      },
      { app: "spotify", href: SHOW.spotify },
      { app: "youtube", href: SHOW.youtube },
    ]);
    expect((await feed.listenLinks(captioned))[0]).toEqual({
      app: "apple-podcasts",
      href: SHOW["apple-podcasts"],
    });
  });

  it("records what the build knows: the newest Episode, who lists which, and which have Transcripts", async () => {
    const feed = await snapshotted();
    expect(await feed.record()).toEqual({
      newestEpisodeGuid: UNTRANSCRIBED,
      episodeListenLinks: { "apple-podcasts": [SAVED] },
      transcripts: [SAVED, CAPTIONED],
      pieces: {},
      cleanedTranscripts: {},
    });
  });

  describe("what it records of an Episode's saved pieces", () => {
    const name = encodeURIComponent(SAVED);
    const recordOf = async (json: object, cleaned?: string) => {
      const saved = {
        [`${name}.json`]: JSON.stringify(json),
        ...(cleaned && { [`${name}.cleaned.vtt`]: vtt(cleaned) }),
      };
      const { pieces, cleanedTranscripts } = await (
        await snapshotted(memorySource({ saved }))
      ).record();
      return { pieces: pieces[SAVED], cleaned: cleanedTranscripts[SAVED] };
    };
    const recap = (text: string) => ({ recap: { status: "written", text } });
    const failed = (tries: number) => ({
      ...recap("Dan ducks."),
      chapters: { status: "failed", reason: `try ${tries}`, tries },
    });

    it("changes with a hand edit to a piece or to the cleaned Transcript", async () => {
      const before = await recordOf(recap("Dan ducks."), "So Stańczyk");
      expect(await recordOf(recap("Dan ducks."), "So Stańczyk")).toEqual(
        before
      );
      const edited = await recordOf(recap("Dan sings."), "So Stańczyk");
      expect(edited.pieces).not.toBe(before.pieces);
      expect(edited.cleaned).toBe(before.cleaned);
      const recleaned = await recordOf(recap("Dan ducks."), "So, Stańczyk");
      expect(recleaned.cleaned).not.toBe(before.cleaned);
    });

    it("changes when a piece is taken out, but not when one fails, which shows no visitor anything new", async () => {
      const before = await recordOf(recap("Dan ducks."));
      expect(before.cleaned).toBeUndefined();
      expect((await recordOf({})).pieces).not.toBe(before.pieces);
      expect(await recordOf(failed(1))).toEqual(before);
      expect(await recordOf(failed(2))).toEqual(before);
    });
  });

  it("records for the build what the feed check records afresh, a failed lookup included", async () => {
    const source = memorySource({
      spotify: {
        key: () => ({
          kind: "set",
          credentials: { clientId: "the-id", clientSecret: "the-secret" },
        }),
        fetch: () => answer("", 404),
      },
    });
    const forCheck = createEpisodeFeed(source, memoryFiles().store, {
      listen: SHOW,
      droppedLinks,
      people: [],
      warn: quiet,
    });
    const snapshot = await forCheck.lookUp({ warn: quiet });
    expect(snapshot.lookups.spotify?.kind).toBe("failed");
    expect(await (await snapshotted(source)).record()).toEqual(
      buildRecord(snapshot)
    );
  });

  it("rebuilds for no first file that holds only failures", async () => {
    const recap = { status: "failed", reason: "529 overloaded", tries: 1 };
    const saved = {
      [`${encodeURIComponent(SAVED)}.json`]: JSON.stringify({ recap }),
    };
    const live = await (await snapshotted()).record();
    const fresh = await (await snapshotted(memorySource({ saved }))).record();
    expect(fresh.pieces).toHaveProperty([SAVED]);
    expect(compareRecords(live, fresh).rebuild).toBe(false);
  });

  it("records no newest Episode for a feed that has none", async () => {
    const empty = FEED.replace(/<item>[\s\S]*<\/item>/, "");
    const feed = await snapshotted(
      memorySource({ feedText: () => Promise.resolve(empty) })
    );
    expect(await feed.record()).toEqual({
      newestEpisodeGuid: null,
      episodeListenLinks: {},
      transcripts: [],
      pieces: {},
      cleanedTranscripts: {},
    });
  });

  it("names the Episode it couldn't find a Transcript for while looking up", async () => {
    const warn = jest.fn();
    const feed = createEpisodeFeed(memorySource(), memoryFiles().store, {
      listen: SHOW,
      droppedLinks,
      people: [],
      warn: quiet,
    });
    await feed.lookUp({ warn });
    expect(warn).toHaveBeenCalledWith(
      `Episode "Episode 3" has no Transcript yet: the feed links none, and the transcripts branch has no ${encodeURIComponent(UNTRANSCRIBED)}.vtt`
    );
  });

  it("names each Episode whose Feed notes keep their footer while looking up, and only then", async () => {
    const warn = jest.fn();
    const feed = createEpisodeFeed(memorySource(), memoryFiles().store, {
      listen: SHOW,
      droppedLinks,
      people: [],
      warn,
    });
    await feed.lookUp({ warn });
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Feed Episode "Episode 3" doesn't end with the Feed notes' footer/
      )
    );
    warn.mockClear();
    await feed.freshEpisodes();
    expect(warn).not.toHaveBeenCalled();
  });

  it("names the Episode whose Listen link opens the show", async () => {
    const warn = jest.fn();
    const { store } = memoryFiles();
    const source = memorySource();
    await store.write(
      await createEpisodeFeed(source, store, {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn: quiet,
      }).lookUp({ warn: quiet })
    );
    const feed = createEpisodeFeed(source, store, {
      listen: SHOW,
      droppedLinks,
      people: [],
      warn,
    });
    await feed.listenLinks((await feed.episodes())[2]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/^Apple Podcasts doesn't list "Episode 1"/)
    );
  });

  it("reads the snapshot once, however many pages ask", async () => {
    const { store } = memoryFiles();
    const reads = jest.spyOn(store, "read");
    const feed = await snapshotted(memorySource(), store);
    reads.mockClear();
    await feed.episodes();
    await feed.record();
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it("fails, saying to run the snapshot script, when there is no snapshot", async () => {
    const feed = createEpisodeFeed(memorySource(), memoryFiles().store, {
      listen: SHOW,
      droppedLinks,
      people: [],
      warn: quiet,
    });
    await expect(feed.episodes()).rejects.toThrow(
      "The feed snapshot .feed-snapshot.json can't be read, so run `npm run snapshot` before `next build` (npm run build does): ENOENT"
    );
  });

  it("fails the look-up when the feed can't be read, so the last good deploy stays live", async () => {
    const feed = createEpisodeFeed(
      memorySource({
        feedText: () => Promise.reject(new Error("Feed answered 503")),
      }),
      memoryFiles().store,
      {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn: quiet,
      }
    );
    await expect(feed.lookUp()).rejects.toThrow("Feed answered 503");
  });

  it("reads the feed afresh, with no snapshot, for Transcribe", async () => {
    const feed = createEpisodeFeed(memorySource(), memoryFiles().store, {
      listen: SHOW,
      droppedLinks,
      people: [],
      warn: quiet,
    });
    expect(await feed.freshEpisodes()).toHaveLength(3);
  });

  it("carries the source's address and whether its Episodes are draft", () => {
    const feed = createEpisodeFeed(
      memorySource({ draft: true }),
      memoryFiles().store,
      { listen: SHOW, droppedLinks, people: [] }
    );
    expect(feed.address).toBe("https://www.spreaker.com/show/1/episodes/feed");
    expect(feed.draft).toBe(true);
  });

  describe("Spotify", () => {
    function spotify(key: SpotifyKey) {
      return {
        key: jest.fn(() => key),
        fetch: jest.fn<ReturnType<Fetch>, Parameters<Fetch>>(() =>
          answer("", 404)
        ),
      };
    }

    it("is asked only of a source that has it", async () => {
      const feed = createEpisodeFeed(memorySource(), memoryFiles().store, {
        listen: SHOW,
        droppedLinks,
        people: [],
        warn: quiet,
      });
      expect((await feed.lookUp({ warn: quiet })).lookups.spotify).toBe(
        undefined
      );
    });

    it("names the app whose lookup failed, once, while looking up", async () => {
      const access = spotify({ kind: "incomplete", reason: "no key" });
      const feed = createEpisodeFeed(
        memorySource({ spotify: access }),
        memoryFiles().store,
        {
          listen: SHOW,
          droppedLinks,
          people: [],
          warn: quiet,
        }
      );
      const warn = jest.fn();
      const { lookups } = await feed.lookUp({ warn });
      expect(lookups.spotify).toEqual({ kind: "failed", reason: "no key" });
      expect(
        warn.mock.calls.filter(([message]) =>
          String(message).startsWith("Spotify lookup failed")
        )
      ).toEqual([
        [
          "Spotify lookup failed, so no Episode has its Spotify Listen link: no key",
        ],
      ]);
    });
  });
});

describe("fileSnapshotStore", () => {
  it("names a snapshot that isn't JSON", async () => {
    const { files, store } = memoryFiles();
    files.set(".feed-snapshot.json", "{");
    await expect(store.read()).rejects.toThrow(
      "The feed snapshot .feed-snapshot.json isn't JSON"
    );
  });

  it("names a snapshot of the wrong shape", async () => {
    const { files, store } = memoryFiles();
    files.set(".feed-snapshot.json", JSON.stringify({ lookups: {} }));
    await expect(store.read()).rejects.toThrow(
      "The feed snapshot .feed-snapshot.json must hold the feed's text, its Transcripts, its AI-written pieces, their books' covers and the apps' lookups"
    );
  });
});
