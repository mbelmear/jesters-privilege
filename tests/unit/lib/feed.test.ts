import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  episodeAddress,
  episodePath,
  findEpisode,
  parseFeed,
} from "@/lib/feed";

const fixture = readFileSync(
  join(process.cwd(), "src/content/feed-fixture.xml"),
  "utf8"
);

// Builds an item shaped like the fixture's. A field set to null is left out.
type ItemFields = {
  title: string | null;
  guid: string | null;
  pubDate: string | null;
  audioUrl: string | null;
  duration: string | null;
  description: string | null;
  episode: string | null;
  episodeType: string | null;
  image: string | null;
};

function item(fields: Partial<ItemFields> = {}): string {
  const f: ItemFields = {
    title: "An Episode",
    guid: "https://api.spreaker.com/episode/1",
    pubDate: "Thu, 12 Nov 2026 12:00:00 +0000",
    audioUrl: "https://dts.podtrac.com/redirect.mp3/example.mp3",
    duration: "1800",
    description: "<![CDATA[Feed notes.]]>",
    episode: "1",
    episodeType: "full",
    image: "https://example.com/episode.jpg",
    ...fields,
  };
  const tag = (name: string, value: string | null) =>
    value === null ? "" : `<${name}>${value}</${name}>`;
  return [
    "<item>",
    tag("title", f.title),
    tag("description", f.description),
    tag("guid", f.guid),
    tag("pubDate", f.pubDate),
    f.audioUrl === null
      ? ""
      : `<enclosure url="${f.audioUrl}" length="1" type="audio/mpeg"/>`,
    tag("itunes:duration", f.duration),
    f.image === null ? "" : `<itunes:image href="${f.image}"/>`,
    tag("itunes:episode", f.episode),
    tag("itunes:episodeType", f.episodeType),
    "</item>",
  ].join("");
}

function feed(...items: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" version="2.0"><channel><title>Jester's Privilege</title><itunes:image href="https://example.com/show.jpg"/>${items.join("")}</channel></rss>`;
}

describe("parseFeed", () => {
  it("reads every field of a full Episode", () => {
    const episode = parseFeed(fixture).find(
      (e) => e.type === "full" && e.number === 1
    );
    const { feedNotesHtml, opening, ...rest } = episode ?? {};
    expect(feedNotesHtml).toContain(
      "Every court needs a Fool, and every age has its celebrity pastors."
    );
    expect(opening?.text).toMatch(/^Every court needs a Fool/);
    expect(rest).toEqual({
      type: "full",
      number: 1,
      guid: "https://api.spreaker.com/episode/70000002",
      title: "Celebrity Pastors",
      publishedAt: new Date("2026-11-12T12:00:00Z"),
      durationSeconds: 2752,
      audioUrl:
        "https://dts.podtrac.com/redirect.mp3/api.spreaker.com/download/episode/70000002/jesters_privilege_1.mp3",
      artworkUrl: "https://jestersprivilegepodcast.com/brand/logo-draft.png",
      transcriptUrl:
        "https://transcription.spreaker.com/starship/6a1f0c4e-0001-4c4d-9e10-000000000001/6a1f0c4e-0001-4c4d-9e10-000000000001.vtt",
    });
  });

  it("keeps bonus and trailer Episodes out of the numbering, addressed by slug", () => {
    const unnumbered = parseFeed(fixture).filter((e) => e.type !== "full");
    expect(unnumbered).toEqual([
      expect.objectContaining({
        type: "bonus",
        slug: "listener-confessions-christmas-edition",
        title: "Listener Confessions: Christmas Edition",
        transcriptUrl: null,
      }),
      expect.objectContaining({
        type: "trailer",
        slug: "introducing-jesters-privilege-trailer",
      }),
    ]);
    unnumbered.forEach((e) => expect(e).not.toHaveProperty("number"));
  });

  it("lists Episodes newest first, whatever order the feed uses", () => {
    const episodes = parseFeed(
      feed(
        item({
          episode: "1",
          guid: "a",
          pubDate: "Thu, 12 Nov 2026 12:00:00 +0000",
        }),
        item({
          episode: "3",
          guid: "c",
          pubDate: "Thu, 07 Jan 2027 12:00:00 +0000",
        }),
        item({
          episode: "2",
          guid: "b",
          pubDate: "Thu, 19 Nov 2026 12:00:00 +0000",
        })
      )
    );
    expect(episodes.map((e) => e.guid)).toEqual(["c", "b", "a"]);
  });

  it("fails when two full Episodes share a number, naming both", () => {
    expect(() =>
      parseFeed(
        feed(
          item({ title: "Celebrity Pastors", episode: "1", guid: "a" }),
          item({ title: "The Holy Fool", episode: "1", guid: "b" })
        )
      )
    ).toThrow(
      'Feed has two full Episodes numbered 1: "Celebrity Pastors" and "The Holy Fool"'
    );
  });

  it("fails when a full Episode lacks a number", () => {
    expect(() =>
      parseFeed(feed(item({ title: "Celebrity Pastors", episode: null })))
    ).toThrow(
      'Feed Episode "Celebrity Pastors" is a full Episode with no number'
    );
    expect(() =>
      parseFeed(feed(item({ title: "Celebrity Pastors", episode: "one" })))
    ).toThrow(
      'Feed Episode "Celebrity Pastors" has an Episode number that isn\'t a whole number: "one"'
    );
  });

  it("treats an Episode with no type as full, as Apple Podcasts does", () => {
    expect(parseFeed(feed(item({ episodeType: null, episode: "7" })))).toEqual([
      expect.objectContaining({ type: "full", number: 7 }),
    ]);
  });

  it.each([
    ["guid", { guid: null }],
    ["publish date", { pubDate: null }],
    ["audio URL", { audioUrl: null }],
    ["duration", { duration: null }],
    ["Feed notes", { description: null }],
  ])("fails when an Episode is missing its %s", (field, fields) => {
    expect(() =>
      parseFeed(feed(item({ title: "Celebrity Pastors", ...fields })))
    ).toThrow(`Feed Episode "Celebrity Pastors" is missing its ${field}`);
  });

  it("names an Episode with no title by its guid", () => {
    expect(() =>
      parseFeed(
        feed(item({ title: null, guid: "https://api.spreaker.com/episode/9" }))
      )
    ).toThrow(
      'Feed Episode with guid "https://api.spreaker.com/episode/9" is missing its title'
    );
  });

  it("fails on a publish date or duration it can't read", () => {
    expect(() =>
      parseFeed(
        feed(item({ title: "Celebrity Pastors", pubDate: "next Thursday" }))
      )
    ).toThrow(
      'Feed Episode "Celebrity Pastors" has a publish date that isn\'t a date: "next Thursday"'
    );
    expect(() =>
      parseFeed(feed(item({ title: "Celebrity Pastors", duration: "long" })))
    ).toThrow(
      'Feed Episode "Celebrity Pastors" has a duration that isn\'t a length of time: "long"'
    );
  });

  it("reads durations written as hours, minutes, and seconds", () => {
    const durations = ["1:02:03", "45:30", "2752"].map(
      (duration) => parseFeed(feed(item({ duration })))[0].durationSeconds
    );
    expect(durations).toEqual([3723, 2730, 2752]);
  });

  it("uses the show's artwork for an Episode without its own, as podcast apps do", () => {
    expect(parseFeed(feed(item({ image: null })))[0].artworkUrl).toBe(
      "https://example.com/show.jpg"
    );
    const noShowArtwork = feed(
      item({ title: "Celebrity Pastors", image: null })
    ).replace('<itunes:image href="https://example.com/show.jpg"/>', "");
    expect(() => parseFeed(noShowArtwork)).toThrow(
      'Feed Episode "Celebrity Pastors" is missing its artwork'
    );
  });

  it("returns no Episodes for a feed with none, before Episode 1 is published", () => {
    expect(parseFeed(feed())).toEqual([]);
  });

  it("fails on something that isn't a feed, such as an HTML error page", () => {
    expect(() =>
      parseFeed("<!doctype html><html><body>Bad gateway</body></html>")
    ).toThrow("Feed has no <channel>; is this an RSS feed?");
  });

  it("sanitizes the Feed notes to paragraphs, line breaks, links, emphasis, and lists", () => {
    const description = [
      '<p style="color:red">Hello <strong>there</strong><script>alert(1)</script></p>',
      "<h2>Heading</h2><br />",
      '<img src="x" onerror="alert(1)"><em>a</em> <b>b</b> <i>c</i>',
      "<ol><li>one</li></ol><ul><li>two</li></ul>",
    ].join("");
    const [episode] = parseFeed(
      feed(item({ description: `<![CDATA[${description}]]>` }))
    );
    expect(episode.feedNotesHtml).toBe(
      "<p>Hello <strong>there</strong></p>Heading<br />" +
        "<em>a</em> <b>b</b> <i>c</i><ol><li>one</li></ol><ul><li>two</li></ul>"
    );
  });

  it("makes Feed notes links open safely in a new tab, and drops unsafe ones", () => {
    const description = [
      '<a href="https://www.instagram.com/jestersprivilege/" target="_self" onclick="x()">Instagram</a>',
      '<a href="mailto:hello@jestersprivilegepodcast.com">Email</a>',
      '<a href="javascript:alert(1)">Bad</a>',
    ].join(" ");
    const [episode] = parseFeed(
      feed(item({ description: `<![CDATA[${description}]]>` }))
    );
    expect(episode.feedNotesHtml).toBe(
      '<a href="https://www.instagram.com/jestersprivilege/" target="_blank" rel="noopener noreferrer">Instagram</a> ' +
        '<a href="mailto:hello@jestersprivilegepodcast.com" target="_blank" rel="noopener noreferrer">Email</a> ' +
        "<a>Bad</a>"
    );
  });

  it("opens each Episode with a plain-text excerpt of its Feed notes", () => {
    const [episode] = parseFeed(
      feed(
        item({
          description:
            '<![CDATA[<p>Faith &amp; folly.</p><p>With <em>three</em> Jesters.<br /><br /><a href="https://example.com">Follow us.</a></p>]]>',
        })
      )
    );
    expect(episode.opening.text).toBe(
      "Faith & folly. With three Jesters. Follow us."
    );
  });

  it("cuts a long excerpt at a word boundary, under 200 characters", () => {
    const sentence = "Every court needs a Fool to tell the king the truth. ";
    const [episode] = parseFeed(
      feed(item({ description: sentence.repeat(10) }))
    );
    expect(episode.opening.text.length).toBeLessThanOrEqual(200);
    expect(episode.opening.text).toMatch(/\S…$/);
    const kept = episode.opening.text.slice(0, -1);
    expect(sentence.repeat(10).startsWith(`${kept} `)).toBe(true);
  });

  it("fails on an Episode type podcast apps don't know", () => {
    expect(() =>
      parseFeed(
        feed(item({ title: "Celebrity Pastors", episodeType: "special" }))
      )
    ).toThrow(
      'Feed Episode "Celebrity Pastors" has type "special"; expected full, bonus, or trailer'
    );
  });

  it("fails when two unnumbered Episodes would share an address", () => {
    expect(() =>
      parseFeed(
        feed(
          item({
            title: "Listener Confessions!",
            episodeType: "bonus",
            guid: "a",
          }),
          item({
            title: "Listener confessions",
            episodeType: "trailer",
            guid: "b",
          })
        )
      )
    ).toThrow(
      'Feed has two Episodes at /episodes/bonus/listener-confessions: "Listener Confessions!" and "Listener confessions"'
    );
  });

  it("fails when an unnumbered Episode's title gives it no address", () => {
    expect(() =>
      parseFeed(feed(item({ title: "🃏 !!", episodeType: "bonus" })))
    ).toThrow(
      'Feed Episode "🃏 !!" has no letters or digits in its title to make its address from'
    );
  });
});

// The footer every Episode's Feed notes ended with in the live feed on
// 2026-12-18, as Spreaker writes it (#355).
const FOOTER =
  "Have questions, comments, criticisms, or topic ideas? Head over to the website below and let us know your thoughts!\u00a0<br /><br />" +
  '<a href="https://jestersprivilegepodcast.com" target="_blank" rel="noreferrer noopener">https://jestersprivilegepodcast.com</a><br /><br />' +
  "Follow us on...<br />" +
  '<b><a href="https://www.instagram.com/jestersprivilegepod/" target="_blank" rel="noreferrer noopener">Instagram</a></b><br />' +
  '<b><a href="https://www.tiktok.com/@jestersprivilegepod" target="_blank" rel="noreferrer noopener">TikTok</a></b><br />' +
  '<b><a href="https://youtube.com/channel/UC6oBtJOwPJferkFMSgjNDvw/" target="_blank" rel="noreferrer noopener">YouTube</a></b><br />';

const BODY =
  'Can a pastor be a theologian? Michael reads <a href="https://frame-poythress.org/">John Frame</a>.<br /><br />';

describe("the Feed notes' footer", () => {
  const parse = (description: string) => {
    const warn = jest.fn<void, [string]>();
    const [episode] = parseFeed(
      feed(
        item({ title: "Pastors", description: `<![CDATA[${description}]]>` })
      ),
      { warn }
    );
    return { episode, log: warn.mock.calls.map(([message]) => message) };
  };

  it("drops the footer from the Episode page and its excerpt, keeping the body's links", () => {
    const { episode, log } = parse(BODY + FOOTER);
    expect(episode.feedNotesHtml).toBe(
      'Can a pastor be a theologian? Michael reads <a href="https://frame-poythress.org/" target="_blank" rel="noopener noreferrer">John Frame</a>.'
    );
    expect(episode.opening.text).toBe(
      "Can a pastor be a theologian? Michael reads John Frame."
    );
    expect(log).toEqual([]);
  });

  it.each([
    ["changed", FOOTER.replace("TikTok", "TikTok and Spotify")],
    ["followed by more", `${FOOTER}Thanks for listening.`],
    ["cut short", FOOTER.slice(FOOTER.indexOf("Follow us on"))],
    ["missing", ""],
  ])(
    "shows the Feed notes whole when the footer is %s, naming the Episode",
    (_, footer) => {
      const { episode, log } = parse(BODY + footer);
      expect(episode.feedNotesHtml).toContain("John Frame");
      if (footer) {
        expect(episode.feedNotesHtml).toContain(
          footer.includes("Spotify") ? "TikTok and Spotify" : "Follow us on..."
        );
      }
      expect(log).toEqual([
        `Feed Episode "Pastors" doesn't end with the Feed notes' footer, so its page shows them whole; has the footer changed in Spreaker?`,
      ]);
    }
  );

  it("is gone from the fixture's Episodes, and kept where the fixture changed it", () => {
    const episodes = parseFeed(fixture);
    const withFooter = episodes.filter((e) =>
      e.feedNotesHtml.includes("Follow us on...")
    );
    expect(withFooter.map((e) => e.title)).toEqual([
      "Listener Confessions: Christmas Edition",
    ]);
    expect(
      episodes.filter((e) => e.feedNotesHtml.includes("Have questions"))
    ).toHaveLength(1);
  });
});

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

describe("findEpisode", () => {
  const episodes = parseFeed(fixture);
  const title = (episode: { title: string } | undefined) => episode?.title;

  it("finds the Episode at an address, between the one before and the one after", () => {
    const found = findEpisode(episodes, ["2"]);
    expect(title(found?.episode)).toBe("The Holy Fool");
    expect(title(found?.previous)).toBe("Celebrity Pastors");
    expect(title(found?.next)).toBe("Mockery and the Prophets");
  });

  it("counts bonus and trailer Episodes among the neighbours", () => {
    const found = findEpisode(episodes, [
      "bonus",
      "listener-confessions-christmas-edition",
    ]);
    expect(title(found?.previous)).toBe("Mockery and the Prophets");
    expect(title(found?.next)).toBe("Is Humor a Virtue?");
  });

  it("has nothing before the first Episode or after the latest", () => {
    const first = findEpisode(episodes, [
      "bonus",
      "introducing-jesters-privilege-trailer",
    ]);
    expect(first?.previous).toBeUndefined();
    expect(title(first?.next)).toBe("Celebrity Pastors");
    const latest = findEpisode(episodes, ["4"]);
    expect(title(latest?.previous)).toBe(
      "Listener Confessions: Christmas Edition"
    );
    expect(latest?.next).toBeUndefined();
  });

  it("finds nothing at an address no Episode has", () => {
    expect(findEpisode(episodes, ["99"])).toBeUndefined();
    expect(findEpisode(episodes, ["bonus"])).toBeUndefined();
    expect(findEpisode([], ["1"])).toBeUndefined();
  });
});
