import {
  docComment,
  glyphsBeyondLatin,
  subsetText,
  unicodeRange,
} from "@/lib/fonts";

describe("glyphsBeyondLatin", () => {
  it("finds the letters outside Google's latin subset, each once, in code point order", () => {
    expect(
      glyphsBeyondLatin([
        "Stańczyk",
        "Velázquez – “Las Meninas”",
        "Dvořák",
        "Stańczyk",
      ])
    ).toBe("ńř");
  });

  it("finds nothing in plain English with typographic punctuation", () => {
    expect(
      glyphsBeyondLatin(["He’s choosing not to take it personally… — €5™"])
    ).toBe("");
  });

  it("keeps a character beyond the Basic Multilingual Plane whole", () => {
    expect(glyphsBeyondLatin(["Jest 🃏"])).toBe("🃏");
  });
});

describe("subsetText", () => {
  it("holds the latin subset plus the glyphs given, and nothing more", () => {
    const text = subsetText("ń");

    expect([...text]).toEqual(
      expect.arrayContaining([..."Stańczyk, Velázquez – “Las Meninas”"])
    );
    expect(glyphsBeyondLatin([text])).toBe("ń");
    // Google's latin unicode-range spans 387 code points.
    expect([...text]).toHaveLength(387 + 1);
  });
});

describe("unicodeRange", () => {
  it("writes code points as a CSS unicode-range, joining runs, in order, each once", () => {
    expect(unicodeRange([0x144, 0x41, 0x42, 0x43, 0x1f0cf, 0x2013, 0x42])).toBe(
      "U+41-43, U+144, U+2013, U+1F0CF"
    );
  });
});

describe("docComment", () => {
  it("keeps a doc comment that fits on one line", () => {
    expect(
      docComment("The UI face's heavier weight, in the same family.")
    ).toBe("/** The UI face's heavier weight, in the same family. */");
  });

  // The generated src/app/fonts.ts is held to 80 columns like any file
  // (tests/unit/comment-width.test.ts).
  it("wraps a longer one at 80 columns, word by word", () => {
    expect(
      docComment(
        "The body italic, not preloaded, so only pages that use it download it. It joins the upright's family, so `font-body` covers both."
      )
    ).toBe(
      [
        "/**",
        " * The body italic, not preloaded, so only pages that use it download it. It",
        " * joins the upright's family, so `font-body` covers both.",
        " */",
      ].join("\n")
    );
  });
});
