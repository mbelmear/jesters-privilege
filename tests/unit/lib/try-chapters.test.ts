/**
 * @jest-environment node
 */
import { tryChapters } from "@/lib/try-chapters";

const vtt =
  [
    "WEBVTT",
    ...["One.", "Two.", "Three.", "Four."].map(
      (text, i) => `00:0${i}.500 --> 00:0${i}.900\n${text}`
    ),
  ].join("\n\n") + "\n";

const sample = (...starts: number[]) =>
  JSON.stringify(starts.map((at) => ({ at, title: `From ${at}` })));

function run(text: string) {
  const log: string[] = [];
  const code = tryChapters(vtt, text, ["Redeemer"], (line) => log.push(line));
  return { code, log };
}

describe("tryChapters", () => {
  it("says of each line whether the guard passes it, with each Chapter and the words it opens on", () => {
    expect(
      run(`${sample(0.5, 1.5, 2.5, 3.5)}\n\n${sample(0.5, 1, 2.5, 3.5)}\n`)
    ).toEqual({
      code: 0,
      log: [
        "passes:",
        "  0:00 From 0.5 | One.",
        "  0:01 From 1.5 | Two.",
        "  0:02 From 2.5 | Three.",
        "  0:03 From 3.5 | Four.",
        'fails, as no cue starts at 1 seconds, where "From 1" does:',
        "  0:00 From 0.5 | One.",
        "  0:01 From 1 | (no cue)",
        "  0:02 From 2.5 | Three.",
        "  0:03 From 3.5 | Four.",
      ],
    });
  });

  it("takes Chapters as they're saved too, to check a hand edit", () => {
    const saved = sample(0.5, 1.5, 2.5, 3.5).replaceAll(
      '"at"',
      '"startSeconds"'
    );
    expect(run(saved).log[0]).toBe("passes:");
  });

  it("holds the titles to the names no Chapter may have", () => {
    const { log } = run(
      sample(0.5, 1.5, 2.5, 3.5).replace("From 1.5", "At Redeemer")
    );
    expect(log[0]).toBe('fails, as they name "Redeemer":');
  });

  it.each(["nope", '{"at": 1}', '[{"at": "1", "title": "One"}]'])(
    "stops at a line that isn't Chapters: %s",
    (line) => {
      expect(run(`\n${line}`)).toEqual({
        code: 1,
        log: [
          'Line 2 isn\'t Chapters: write [{"at": 83.46, "title": "..."}, ...]',
        ],
      });
    }
  );

  it("says so when there are none to try", () => {
    expect(run("\n")).toEqual({
      code: 1,
      log: ["No Chapters to try: put a list of them on each line"],
    });
  });
});
