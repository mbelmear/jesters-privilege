import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  feed,
  getBuildRecord,
  getEpisodes,
  getShowNotes,
  getTranscript,
} from "@/content/feed";
import { noteName } from "@/lib/margin-notes";
import {
  cleanedFileName,
  parseCues,
  transcriptFileName,
} from "@/lib/transcript";
import { cleanupProblem } from "@/lib/transcript-cleanup";
import { srcDir } from "../../paths";

// The fixture's feed, read through its snapshot as a build reads it
// (tests/fixture-feed.ts). A warning (a host's unreadable Transcript) fails the
// test, via jest.setup.ts, unless a test expects one.
describe("the fixture's Transcripts", () => {
  async function episode(title: string) {
    const found = (await getEpisodes()).find((e) => e.title === title);
    if (!found) throw new Error(`The fixture has no Episode "${title}"`);
    return found;
  }

  async function words(title: string): Promise<string | undefined> {
    return (await getTranscript(await episode(title)))?.paragraphs
      .map(({ text }) => text)
      .join(" ");
  }

  it("gives every fixture Episode with a Transcript link a readable Transcript", async () => {
    const linked = (await getEpisodes()).filter((e) => e.transcriptUrl);
    expect(linked.length).toBeGreaterThan(0);
    for (const e of linked) {
      expect((await getTranscript(e))?.paragraphs.length).toBeGreaterThan(1);
    }
  });

  it("reads the site's own Transcript of an Episode the feed links none for", async () => {
    const humor = await episode("Is Humor a Virtue?");
    expect(humor.transcriptUrl).toBeNull();
    expect(await words("Is Humor a Virtue?")).toContain("start with a pun");
  });

  it("shows the cleaned Transcript of an Episode that has one, its times the raw one's", async () => {
    const humor = await episode("Is Humor a Virtue?");
    const shown = await getTranscript(humor);
    expect(shown?.cleaned).toBe(true);
    expect(await words("Is Humor a Virtue?")).toContain("eutrapelia");
    expect(await words("Is Humor a Virtue?")).not.toContain("you trapelia");
    expect((await getTranscript(await episode("The Holy Fool")))?.cleaned).toBe(
      false
    );
    const file = (name: string) =>
      readFileSync(join(srcDir, "content/saved-transcripts", name), "utf8");
    const raw = parseCues(file(transcriptFileName(humor.guid)));
    const cleaned = parseCues(file(cleanedFileName(humor.guid)));
    expect(
      cleanupProblem(
        raw,
        cleaned.map(({ startSeconds, text }) => ({ at: startSeconds, text }))
      )
    ).toBeNull();
  });

  it("has Chapters for one Episode, and none for the rest", async () => {
    const humor = await getTranscript(await episode("Is Humor a Virtue?"));
    expect(humor?.chapters.length).toBeGreaterThanOrEqual(4);
    const fool = await getTranscript(await episode("The Holy Fool"));
    expect(fool?.chapters).toEqual([]);
  });

  it("has Margin notes for one Episode, and none for the rest", async () => {
    const humor = await getTranscript(await episode("Is Humor a Virtue?"));
    expect(humor?.notes).toEqual([
      {
        kind: "person",
        startSeconds: 10.127,
        name: "Thomas Aquinas",
        url: null,
        card: expect.objectContaining({ name: "Thomas Aquinas" }) as unknown,
      },
      {
        kind: "book",
        startSeconds: 10.127,
        name: "Summa Theologiae",
        url: "https://www.newadvent.org/summa/3168.htm",
      },
      {
        kind: "scripture",
        startSeconds: 37.963,
        reference: "Ecclesiastes 3:4",
        url: "https://www.esv.org/Ecclesiastes+3:4/",
      },
    ]);
    const fool = await getTranscript(await episode("The Holy Fool"));
    expect(fool?.notes).toEqual([]);
    const placed = await getShowNotes(await episode("Is Humor a Virtue?"));
    expect(placed.notes.map(noteName)).toEqual([
      "Thomas Aquinas",
      "Ecclesiastes 3:4",
    ]);
  });

  it("prefers the Transcript the feed links to the site's own", async () => {
    expect(await words("Celebrity Pastors")).not.toContain(
      "This saved Transcript loses"
    );
    expect(await words("Celebrity Pastors")).toContain("So the reason");
  });

  it("leaves an Episode with neither without one, and the snapshot's log says why", async () => {
    expect(
      await words("Listener Confessions: Christmas Edition")
    ).toBeUndefined();
    const warn = jest.fn();
    await feed.lookUp({ warn });
    expect(warn).toHaveBeenCalledWith(
      'Episode "Listener Confessions: Christmas Edition" has no Transcript yet: the feed links none, and the transcripts branch has no https%3A%2F%2Fapi.spreaker.com%2Fepisode%2F70000005.vtt'
    );
  });

  it("records every Episode with a Transcript for the build manifest", async () => {
    expect((await getBuildRecord()).transcripts).toEqual([
      "https://api.spreaker.com/episode/70000006",
      "https://api.spreaker.com/episode/70000004",
      "https://api.spreaker.com/episode/70000003",
      "https://api.spreaker.com/episode/70000002",
      "https://api.spreaker.com/episode/70000001",
    ]);
  });
});
