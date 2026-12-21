/**
 * @jest-environment node
 */
import { rewrapComments } from "@/lib/rewrap-comments";

const lines = (...each: string[]) => each.join("\n");

describe("rewrapComments", () => {
  it("refills a paragraph with a line past 80 columns", () => {
    expect(
      rewrapComments(
        lines(
          "// The Episode writer asks Claude for the pieces of an Episode's page that AI writes, and",
          "// saves them.",
          "const x = 1;"
        )
      )
    ).toBe(
      lines(
        "// The Episode writer asks Claude for the pieces of an Episode's page that AI",
        "// writes, and saves them.",
        "const x = 1;"
      )
    );
  });

  it("keeps the comment's indent", () => {
    expect(
      rewrapComments(
        lines(
          "  // Transcript, Recap, Show notes, Chapters or Margin notes, each note that doesn't fit",
          "  // its Transcript."
        )
      )
    ).toBe(
      lines(
        "  // Transcript, Recap, Show notes, Chapters or Margin notes, each note that",
        "  // doesn't fit its Transcript."
      )
    );
  });

  it("leaves a paragraph with no long line as written", () => {
    const short = lines("// A short line,", "// and a deliberate break.");
    expect(rewrapComments(short)).toBe(short);
  });

  it("refills only the paragraph with the long line", () => {
    expect(
      rewrapComments(
        lines(
          "// First paragraph,",
          "// broken short.",
          "//",
          "// Second paragraph, which runs on past the end of the line by a good few more words.",
          "const y = 2;",
          "// Third,",
          "// also short."
        )
      )
    ).toBe(
      lines(
        "// First paragraph,",
        "// broken short.",
        "//",
        "// Second paragraph, which runs on past the end of the line by a good few more",
        "// words.",
        "const y = 2;",
        "// Third,",
        "// also short."
      )
    );
  });

  it("leaves a list as written, and ends the paragraph above it", () => {
    const list = lines(
      "// Easy to miss, beyond the writer, the feed and the page, and a few more of these:",
      "// - The guard refuses the Jesters' church and gets a try- script of its own, listed",
      "//   in docs/merging.md.",
      "// - A hand edit skips the guard."
    );
    expect(rewrapComments(list)).toBe(
      lines(
        "// Easy to miss, beyond the writer, the feed and the page, and a few more of",
        "// these:",
        ...list.split("\n").slice(1)
      )
    );
  });

  it("keeps a directive on its own line", () => {
    const directive = lines(
      "// @ts-expect-error",
      "// prettier-ignore",
      "// The ESV API's answer is narrowed below, once its fields are read one by one, here."
    );
    expect(rewrapComments(directive)).toBe(
      lines(
        "// @ts-expect-error",
        "// prettier-ignore",
        "// The ESV API's answer is narrowed below, once its fields are read one by one,",
        "// here."
      )
    );
  });

  it("joins a line that only starts with an @, like a package's name", () => {
    expect(
      rewrapComments(
        lines(
          "// The CSS compiles through the same Tailwind plugin as Next's own, which is",
          "// @tailwindcss/turbopack, the build's own, so both compile with one version of it."
        )
      )
    ).toBe(
      lines(
        "// The CSS compiles through the same Tailwind plugin as Next's own, which is",
        "// @tailwindcss/turbopack, the build's own, so both compile with one version of",
        "// it."
      )
    );
  });

  it("opens no line on what would read as a list item or a directive", () => {
    const filled = rewrapComments(
      lines(
        "// Each of these falls where a line would break: a list of steps, each one - and a",
        "// directive's name, which here is just a word in a sentence: @ts-expect-error, then 1. more"
      )
    ).split("\n");
    expect(filled.length).toBeGreaterThan(2);
    expect(filled.map((line) => line.slice(3))).not.toContainEqual(
      expect.stringMatching(/^(?:- |\d+\. |@ts-)/)
    );
    expect(rewrapComments(filled.join("\n"))).toBe(filled.join("\n"));
  });

  it("keeps a code span whole", () => {
    expect(
      rewrapComments(
        "// Try it on a live Episode with `npm run try-margin-notes -- <transcript.vtt> <file>`."
      )
    ).toBe(
      lines(
        "// Try it on a live Episode with",
        "// `npm run try-margin-notes -- <transcript.vtt> <file>`."
      )
    );
  });

  it("leaves a `//` line inside a string as it is", () => {
    const fixtures = [
      "const sample = `",
      "// a line of the sample that runs on past the end of the line by a good few words",
      "// and another",
      "`;",
      "const regex = /\\/\\/ x/;",
    ].join("\n");
    expect(rewrapComments(fixtures)).toBe(fixtures);
    const jsx = [
      "const page = (",
      "  <p>",
      "    // text a visitor reads, which runs on past the end of the line by a few words",
      "  </p>",
      ");",
    ].join("\n");
    expect(rewrapComments(jsx, "tsx")).toBe(jsx);
  });

  it("leaves lines that can't wrap, and those beside them, as written", () => {
    const unwrappable = lines(
      "// Read on 2026-12-07: https://docs.github.com/en/actions/reference/security/securely-using",
      "// Usage: npm run try-margin-notes -- <transcript.vtt> <file with a JSON list on each line>",
      "//   npm run try-margin-notes -- a-very-long-transcript-name.vtt a-very-long-list-of-notes.txt",
      "// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- the answer is narrowed"
    );
    expect(rewrapComments(unwrappable)).toBe(unwrappable);
  });

  it("puts a word longer than a line on a line of its own", () => {
    const word = "x".repeat(90);
    expect(rewrapComments(lines(`// See ${word} for why.`))).toBe(
      lines("// See", `// ${word}`, "// for why.")
    );
  });

  it("leaves code, a comment after code, and block comments alone", () => {
    const rest = lines(
      `const long = "${"y".repeat(80)}";`,
      `call(); // a trailing comment that runs on past the end of the line by a few words`,
      `/* a block comment that runs on past the end of the line by a good few words */`
    );
    expect(rewrapComments(rest)).toBe(rest);
  });
});
