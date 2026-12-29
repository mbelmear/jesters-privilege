import { lexicon } from "@/content/lexicon";
import type { LexiconEntry } from "@/lib/lexicon";

const entries: readonly LexiconEntry[] = lexicon;

describe("the Lexicon", () => {
  // The terms Michael asked it to start with (#422).
  it("defines the terms the show has used", () => {
    expect(entries.map(({ term }) => term)).toEqual(
      expect.arrayContaining([
        "eschatology",
        "amillennialism",
        "postmillennialism",
        "premillennialism",
        "dispensationalism",
        "credobaptism",
        "paedobaptism",
        "covenantal",
        "presuppositional",
        "AOG",
      ])
    );
    for (const { definition } of entries) expect(definition).toMatch(/\.$/);
  });

  it("gives no term, form or mishearing to two entries", () => {
    const names = entries.flatMap(({ term, forms, mishearings }) =>
      [term, ...forms, ...mishearings].map((name) => name.toLowerCase())
    );
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });
});
