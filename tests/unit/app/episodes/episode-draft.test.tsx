import { render } from "@testing-library/react";
import EpisodePage from "@/app/episodes/[...address]/page";
import type { ContentValue } from "@/lib/content";
import { getEpisodes, getTranscript } from "@/content/feed";
import { episodeAddress } from "@/lib/episode-path";

// What the page hands the ribbon, whose own test covers what it does with it.
// The fixture's Episodes are drafts themselves, so the ribbon always shows
// here.
const mockUses: ContentValue[] = [];
jest.mock("@/components/draft-ribbon", () => ({
  DraftRibbon: (props: { uses: readonly ContentValue[] }) => {
    mockUses.push(...props.uses);
    return null;
  },
}));

describe("the Episode page's DRAFT ribbon", () => {
  // The fixture's Apple lookup may not list an Episode, which the build logs.
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("is told of each Person card the page's notes open", async () => {
    for (const episode of await getEpisodes()) {
      const notes = (await getTranscript(episode))?.notes ?? [];
      const card = notes.flatMap((note) =>
        note.kind === "person" && note.card ? [note.card] : []
      )[0];
      if (card === undefined) continue;
      render(
        await EpisodePage({
          params: Promise.resolve({ address: episodeAddress(episode) }),
          searchParams: Promise.resolve({}),
        })
      );
      expect(mockUses).toContainEqual(card);
      return;
    }
    throw new Error("No fixture Episode has a Person card");
  });
});
