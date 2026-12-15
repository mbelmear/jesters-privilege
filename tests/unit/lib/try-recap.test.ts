/**
 * @jest-environment node
 */
import { tryRecaps } from "@/lib/try-recap";

const RULES = {
  jesters: ["Michael Belmear", "Dan Collins", "Aaron Canen"],
  neverNamed: ["Redeemer"],
};

function episode(title: string, feedNotesHtml: string) {
  return { guid: title, title, feedNotesHtml, transcriptUrl: null };
}

const prophets = episode("Mockery", "<p>Elijah mocks the prophets.</p>");
const pastors = episode("Pastors", "<p>The Jesters try celebrity.</p>");

async function run(
  text: string,
  transcripts: { [title: string]: string | null }
) {
  const log: string[] = [];
  const code = await tryRecaps(text, [prophets, pastors], RULES, {
    transcript: async ({ title }) => transcripts[title] ?? null,
    log: (line) => log.push(line),
  });
  return { code, log };
}

const vtt = (words: string) =>
  `WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n${words}\n`;

describe("tryRecaps", () => {
  it("says what the guard makes of each Recap for each Episode", async () => {
    const { code, log } = await run(
      "Elijah heckles. Nobody ducks.\n\n  Calvin heckles. Nobody ducks.  \n",
      { Mockery: vtt("Nobody ducks."), Pastors: vtt("Calvin ducks.") }
    );
    expect(log).toEqual([
      "Mockery",
      "  passes: Elijah heckles. Nobody ducks.",
      '  fails, as it has "Calvin", which isn\'t in the Feed notes or the Transcript: Calvin heckles. Nobody ducks.',
      "Pastors",
      '  fails, as it has "Elijah", which isn\'t in the Feed notes or the Transcript: Elijah heckles. Nobody ducks.',
      "  passes: Calvin heckles. Nobody ducks.",
    ]);
    expect(code).toBe(0);
  });

  it("names an Episode with no Transcript, which the writer would skip", async () => {
    const { code, log } = await run("Calvin heckles. Nobody ducks.", {
      Pastors: vtt("Calvin ducks."),
    });
    expect(log).toEqual([
      "Mockery",
      "  skipped: it has no Transcript",
      "Pastors",
      "  passes: Calvin heckles. Nobody ducks.",
    ]);
    expect(code).toBe(0);
  });

  it("fails when it tried nothing", async () => {
    expect(await run(" \n", { Pastors: vtt("Calvin ducks.") })).toEqual({
      code: 1,
      log: ["No Recaps to try: put one on each line"],
    });
    const { code, log } = await run("Calvin heckles. Nobody ducks.", {});
    expect(log.at(-1)).toBe("No Episode has a Transcript to try them on");
    expect(code).toBe(1);
  });
});
