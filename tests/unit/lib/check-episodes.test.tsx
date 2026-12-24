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
import { BUILD_MANIFEST_PATH, buildRecord } from "@/lib/build-manifest";
import { checkEpisodes } from "@/lib/check-episodes";
import type { FeedSnapshot } from "@/lib/episode-feed";
import { episodeAddress, episodePath } from "@/lib/episode-path";
import { findEpisode } from "@/lib/feed";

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
async function check(changed: Record<string, string | null> = {}) {
  const log: string[] = [];
  const manifest = JSON.stringify({
    ...buildRecord(snapshot),
    commit: null,
    version: "1.0.0",
  });
  const code = await checkEpisodes({
    lookUp: async () => snapshot,
    siteUrl: SITE,
    fetch: async (url) => {
      const path = url.slice(SITE.length);
      const text =
        path in changed
          ? changed[path]
          : path === BUILD_MANIFEST_PATH
            ? manifest
            : (pages.get(path) ?? null);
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
