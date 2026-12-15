import { phraseHits } from "../phrase-hits";

const phrase = /\bjester's red nose\b/i;

describe("phraseHits", () => {
  it("finds a phrase on the line it is on, as it is written", () => {
    expect(phraseHits("One\nThe Jester's red nose shines", phrase)).toEqual([
      { line: 2, text: "Jester's red nose" },
    ]);
  });

  // A search line by line misses each of these, as it did one in
  // scripts/fonts.ts (#358).
  it.each([
    [
      "a // comment",
      "const a = 1;\n  // any <b> the jester's\n  // red nose shines",
    ],
    [
      "a block comment",
      "/**\n * any <b> the jester's\n * red nose shines\n */",
    ],
    ["a JSX comment", "<p>\n{/* any <b> the jester's\n    red nose shines */}"],
    ["a shell or YAML comment", "set -e\n# any <b> the jester's\n# red nose"],
    ["a Markdown quote", "Intro\n> any <b> the jester's\n> red nose shines"],
    ["plain text", "WEBVTT\nany <b> the jester's\nred nose shines"],
  ])("finds one wrapped in %s, on the line it starts", (_, source) => {
    expect(phraseHits(source, phrase)).toEqual([
      { line: 2, text: "jester's red nose" },
    ]);
  });

  it("finds one that ends its paragraph", () => {
    expect(phraseHits("/* his red nose */\n", /red nose$/)).toEqual([
      { line: 1, text: "red nose" },
    ]);
  });

  it("finds every one", () => {
    expect(
      phraseHits("jester's red nose, jester's red\nnose", phrase)
    ).toHaveLength(2);
  });

  it.each([
    ["a blank line", "the jester's\n\nred nose"],
    ["an empty comment line", "// the jester's\n//\n// red nose"],
  ])("doesn't join text across %s", (_, source) => {
    expect(phraseHits(source, phrase)).toEqual([]);
  });

  it("holds a phrase with a gap in it to one paragraph", () => {
    const gap = /\bawaits two\b[^.]*\bmeasures once\b/;
    expect(phraseHits("awaits two\nframes, measures once", gap)).toHaveLength(
      1
    );
    expect(phraseHits("awaits two\n\nframes, measures once", gap)).toEqual([]);
    expect(
      phraseHits("/*\n * awaits two\n */\nframes, measures once", gap)
    ).toEqual([]);
  });

  it("keeps an issue number that starts a line", () => {
    expect(phraseHits("// as it was until\n// #7", /\buntil #7\b/)).toEqual([
      { line: 1, text: "until #7" },
    ]);
  });
});
