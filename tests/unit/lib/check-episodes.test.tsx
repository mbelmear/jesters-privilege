import { render } from "@testing-library/react";
import { EpisodeDetails } from "@/components/episode-details";
import { content } from "@/content";
import {
  feed,
  getBookCards,
  getEpisodes,
  getShowNotes,
  getTranscript,
} from "@/content/feed";
import { people } from "@/content/people";
import { BUILD_MANIFEST_PATH, buildRecord } from "@/lib/build-manifest";
import { checkEpisodes } from "@/lib/check-episodes";
import type { FeedSnapshot } from "@/lib/episode-feed";
import { episodeAddress, episodePath } from "@/lib/episode-path";
import { findEpisode } from "@/lib/feed";
import type { Person } from "@/lib/people";

const SITE = "https://example.com";
let snapshot: FeedSnapshot;
// Each fixture Episode's page as the site itself renders it, by its path.
const pages = new Map<string, string>();

beforeAll(async () => {
  snapshot = await feed.lookUp({ warn: () => {} });
  const episodes = await getEpisodes();
  for (const episode of episodes) {
    const sequence = findEpisode(episodes, episodeAddress(episode));
    if (!sequence) throw new Error(`No Episode at ${episodePath(episode)}`);
    const { container, unmount } = render(
      <EpisodeDetails
        sequence={sequence}
        showNotes={await getShowNotes(episode)}
        books={await getBookCards(episode)}
        transcript={await getTranscript(episode)}
        listenLinks={[]}
        copy={content.episodePage}
        listenCopy={content.listen}
        playerCopy={content.shell.player}
      />
    );
    pages.set(episodePath(episode), container.innerHTML);
    unmount();
  }
});

// The live site, serving those pages but for the ones given.
async function check(
  changed: Record<string, string | null> = {},
  read: FeedSnapshot = snapshot,
  known: readonly Person[] = people
) {
  const log: string[] = [];
  const manifest = JSON.stringify({
    ...buildRecord(snapshot),
    commit: null,
    version: "1.0.0",
  });
  const code = await checkEpisodes({
    lookUp: async () => read,
    people: known,
    siteUrl: SITE,
    fetch: async (url) => {
      const path = url.slice(SITE.length);
      const text =
        path in changed
          ? changed[path]
          : path === BUILD_MANIFEST_PATH
            ? manifest
            : (pages.get(path) ?? null);
      // Made up: the pages rendered above, as the live site would serve them.
      // By hand, since jsdom, which renders them, has no Response.
      // eslint-disable-next-line no-restricted-syntax
      return {
        ok: text !== null,
        status: text === null ? 404 : 200,
        statusText: "",
        text: async () => text ?? "",
      };
    },
    log: (line) => log.push(line),
  });
  return { code, log: log.join("\n") };
}

// The fixture's Episode with every piece.
const FULL = "/episodes/4";
const change = (from: string | RegExp, to: string) => {
  const page = pages.get(FULL) ?? "";
  const changed = page.replace(from, to);
  expect(changed).not.toBe(page);
  return { [FULL]: changed };
};

describe("checkEpisodes", () => {
  it("passes when every page shows all that's saved for it", async () => {
    const { code, log } = await check();
    expect(log).not.toContain("MISSING");
    expect(code).toBe(0);
    for (const path of pages.keys()) expect(log).toContain(`${path} "`);
  });

  it("fails on a Margin note gone from the Transcript, though its words are still said", async () => {
    const note = /<button[^>]*data-note="scripture"[^>]*>.*?<\/button>/;
    const { code, log } = await check(change(note, ""));
    expect(log).toMatch(/Margin notes: 1 of \d+ MISSING/);
    expect(code).toBe(1);
  });

  // The page shows "Augustine" as "Augustine of Hippo".
  it("looks for a person's full name where they have a Person card, and the noted one where not", async () => {
    const [first] = people;
    const known: Person = {
      ...first,
      name: "Thomas of Aquino",
      aliases: ["Thomas Aquinas"],
    };
    const renamed = {
      [FULL]: (pages.get(FULL) ?? "").replaceAll(
        "Thomas Aquinas</button>",
        "Thomas of Aquino</button>"
      ),
    };
    expect(renamed[FULL]).not.toBe(pages.get(FULL));
    expect((await check(renamed, snapshot, [known])).code).toBe(0);
    const { code, log } = await check(renamed, snapshot, []);
    expect(log).toContain('MISSING, first "Thomas Aquinas"');
    expect(code).toBe(1);
  });

  it("fails on a Book card gone, though the Show notes still link the book", async () => {
    const books = [...snapshot.pieces.values()].flatMap(({ bookCards }) =>
      bookCards?.status === "written" ? bookCards.books : []
    );
    const page = pages.get(FULL) ?? "";
    const book = books.find(({ title }) => page.includes(title));
    if (!book) throw new Error(`${FULL} has no Book card`);
    const card = new RegExp(`<li[^>]*>(?:(?!</li>).)*${book.title}.*?</li>`);
    const link = `<ul><li><a href="${book.url}">${book.title}</a></li></ul>`;
    const { code, log } = await check(change(card, link));
    expect(log).toMatch(/Book cards: 1 of \d+ MISSING/);
    expect(code).toBe(1);
  });

  it("doesn't look for a single Chapter in a list, since the page shows none", async () => {
    const pieces = new Map(
      [...snapshot.pieces].map(([guid, saved]) => [
        guid,
        saved.chapters?.status === "written"
          ? {
              ...saved,
              chapters: {
                ...saved.chapters,
                chapters: saved.chapters.chapters.slice(0, 1),
              },
            }
          : saved,
      ])
    );
    const { log } = await check(change(/<ol[^>]*>.*?<\/ol>/, ""), {
      ...snapshot,
      pieces,
    });
    expect(log).not.toMatch(/Chapters: .* MISSING/);
  });

  it.each([
    ["list", /<ol[^>]*>.*?<\/ol>/],
    ["headings", /<h3.*?<\/h3>/g],
  ])("fails on the Chapters' %s gone", async (_, part) => {
    const { code, log } = await check(change(part, ""));
    expect(log).toMatch(/Chapters: (\d+) of \1 MISSING/);
    expect(code).toBe(1);
  });

  it("fails on a paragraph of the Transcript gone", async () => {
    const paragraph = /<p class="text-lg leading-relaxed">.*?<\/p>/;
    const { code, log } = await check(change(paragraph, ""));
    expect(log).toMatch(/Transcript \(\w+\), by cue: \d+ of \d+ MISSING/);
    expect(code).toBe(1);
  });

  // The page says it once here, then goes on; both cues do.
  it("fails on a lost cue whose words are said again later", async () => {
    const said = /<p class="text-lg leading-relaxed">/g;
    const page = (pages.get(FULL) ?? "").replace(said, "$&Yeah. ");
    const guid = (await getEpisodes()).find(
      (e) => episodePath(e) === FULL
    )?.guid;
    const saved = snapshot.transcripts.get(guid ?? "");
    if (!guid || !saved) throw new Error(`${FULL} has no Transcript`);
    const count = page.split("Yeah. ").length - 1;
    expect(count).toBeGreaterThan(1);
    const vtt =
      "WEBVTT\n\n00:00.000 --> 00:01.000\nYeah.\n\n00:01.000 --> 00:02.000\nYeah.\n";
    const { log } = await check(
      { [FULL]: page },
      {
        ...snapshot,
        transcripts: new Map([
          ...snapshot.transcripts,
          [guid, { ...saved, vtt }],
        ]),
      }
    );
    expect(log).toContain('1 of 2 MISSING, first "Yeah."');
  });

  it("fails when what the site was built with is gone", async () => {
    const { code, log } = await check(
      {},
      { ...snapshot, transcripts: new Map(), pieces: new Map() }
    );
    expect(log).toContain("have left the branch or the feed");
    expect(code).toBe(1);
  });

  it("fails on a Recap that's only in the page's scripts", async () => {
    const recap = [...snapshot.pieces.values()].flatMap(({ recap }) =>
      recap?.status === "written" ? [recap.text] : []
    );
    const page = pages.get(FULL) ?? "";
    const text = recap.find((words) => page.includes(words));
    if (text === undefined) throw new Error(`${FULL} has no Recap`);
    const { code, log } = await check(change(text, `<script>${text}</script>`));
    expect(log).toMatch(/Recap: 1 of 1 MISSING/);
    expect(code).toBe(1);
  });

  it("fails when the site was built from older pieces", async () => {
    const { code, log } = await check({
      [BUILD_MANIFEST_PATH]: JSON.stringify({
        ...buildRecord(snapshot),
        pieces: {},
        commit: null,
        version: "1.0.0",
      }),
    });
    expect(log).toContain("have changed since the live site was built");
    expect(code).toBe(1);
  });

  it("names a page that isn't there, and still checks the rest", async () => {
    const { code, log } = await check({ [FULL]: null });
    expect(log).toContain(`${SITE}${FULL} answered 404`);
    expect(log).toContain("/episodes/2 ");
    expect(code).toBe(1);
  });
});
