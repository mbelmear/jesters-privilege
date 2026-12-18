/**
 * @jest-environment node
 */
import { tryCleanup } from "@/lib/try-cleanup";

const vtt = (...cues: string[]) =>
  [
    "WEBVTT",
    ...cues.map((text, i) => `00:0${i}.000 --> 00:0${i}.900\n${text}`),
  ].join("\n\n") + "\n";

const raw = vtt(
  "so stanchik walks into a tavern",
  "and nobody laughs at him at all"
);

function run(cleaned: string) {
  const log: string[] = [];
  return { code: tryCleanup(raw, cleaned, (line) => log.push(line)), log };
}

describe("tryCleanup", () => {
  it("passes a cleanup the guard would, showing each cue whose words changed", () => {
    expect(
      run(
        vtt(
          "So Stańczyk walks into a tavern,",
          "and nobody laughs at him at all."
        )
      )
    ).toEqual({
      code: 0,
      log: [
        "0 seconds: so stanchik walks into a tavern",
        "        -> So Stańczyk walks into a tavern,",
        "passes: it changes 1 of 13 words",
      ],
    });
  });

  it("fails one the guard would, with its reason", () => {
    expect(run(vtt("So Stańczyk walks into a tavern,"))).toEqual({
      code: 1,
      log: ["fails, as it has 1 cues, not 2"],
    });
    const { code, log } = run(vtt("So Stańczyk walks in.", "Nobody laughs."));
    expect(code).toBe(1);
    expect(log.at(-1)).toBe(
      "fails, as it changes 9 of 13 words, more than 10%"
    );
  });
});
