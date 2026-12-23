import { readFileSync } from "node:fs";
import { join } from "node:path";
import { episodeAddress, episodePath } from "@/lib/episode-path";
import { parseFeed } from "@/lib/feed";

const fixture = readFileSync(
  join(process.cwd(), "src/content/feed-fixture.xml"),
  "utf8"
);

describe("episodePath", () => {
  it("addresses a full Episode by number and the rest by slug (ADR 0002)", () => {
    expect(parseFeed(fixture).map(episodePath)).toEqual(
      expect.arrayContaining([
        "/episodes/1",
        "/episodes/bonus/listener-confessions-christmas-edition",
        "/episodes/bonus/introducing-jesters-privilege-trailer",
      ])
    );
  });
});

describe("episodeAddress", () => {
  it("gives the segments of the Episode's page under /episodes", () => {
    const episodes = parseFeed(fixture);
    expect(episodes.map(episodeAddress)).toEqual([
      ["4"],
      ["bonus", "listener-confessions-christmas-edition"],
      ["3"],
      ["2"],
      ["1"],
      ["bonus", "introducing-jesters-privilege-trailer"],
    ]);
  });
});
