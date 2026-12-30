/**
 * @jest-environment node
 */
import { checkScriptureNotes } from "@/lib/margin-notes";
import { parseReference, type FoundPassage } from "@/lib/passage";

// What the guard makes of a note on a passage someone alludes to: neither
// names nor quotes. The speech is the live Episodes', and the passages are the
// World English Bible's or the King James's, both in the public domain, since
// the ESV's text stays out of the repo (ADR 0006).
const PASSAGES: Record<string, string> = {
  "Hosea 4:6":
    "My people are destroyed for lack of knowledge. Because you have rejected knowledge, I will also reject you, that you may be no priest to me. Because you have forgotten your God’s law, I will also forget your children.",
  "Psalm 127:3-5":
    "Behold, children are a heritage of the LORD. The fruit of the womb is his reward. As arrows in the hand of a mighty man, so are the children of youth. Happy is the man who has his quiver full of them. They won’t be disappointed when they speak with their enemies in the gate.",
  "Ephesians 2:8-9":
    "for by grace you have been saved through faith, and that not of yourselves; it is the gift of God, not of works, that no one would boast.",
  "Hebrews 9:15":
    "For this reason he is the mediator of a new covenant, since a death has occurred for the redemption of the transgressions that were under the first covenant, that those who have been called may receive the promise of the eternal inheritance.",
  "Acts 2:38":
    "Peter said to them, “Repent, and be baptized, every one of you, in the name of Jesus Christ for the forgiveness of sins, and you will receive the gift of the Holy Spirit.",
  "Proverbs 2:6":
    "For the LORD gives wisdom. Out of his mouth comes knowledge and understanding.",
  "Proverbs 22:6":
    "Train up a child in the way he should go, and when he is old he will not depart from it.",
  "Genesis 41:43":
    "He made him ride in the second chariot which he had. They cried before him, “Bow the knee!” He set him over all the land of Egypt.",
};

// A passage as the ESV API finds it.
function found(reference: string): FoundPassage | null {
  const text = PASSAGES[reference];
  const asked = parseReference(reference);
  if (text === undefined || asked === null) return null;
  const { from, fromVerse = 1, to } = asked;
  return {
    reference,
    html: `<p><b class="chapter-num">${from}:${fromVerse}&nbsp;</b>${text} (ESV)</p>`,
    first: { chapter: from, verse: fromVerse },
    last: { chapter: from, verse: to ?? fromVerse },
  };
}

// Whether a note on `reference` at the first cue is kept, given each cue's
// words, four seconds apart.
async function keeps(reference: string, ...said: string[]): Promise<boolean> {
  const cues = said.map((text, i) => ({ startSeconds: i * 4, text }));
  const { kept, dropped } = await checkScriptureNotes(
    [{ at: 0, reference }],
    cues,
    async (asked) => found(asked)
  );
  if (kept.length === 0) {
    expect(dropped[0].reason).toBe(
      "it isn't said aloud there, nor are its words quoted or echoed"
    );
  }
  return kept.length === 1;
}

describe("a passage alluded to", () => {
  it.each([
    [
      "loosely quoted (Episode 3, 23:13)",
      "Hosea 4:6",
      [
        "And what, what is God's charge against the people?",
        "My people perish for lack of knowledge.",
      ],
    ],
    [
      "loosely quoted again (Episode 3, 38:28)",
      "Hosea 4:6",
      [
        "And so kind of like what Aaron was saying,",
        "my people perish for a lack of knowledge. And then it takes people who",
      ],
    ],
    [
      "credited to the wrong book (Episode 4, 14:42)",
      "Psalm 127:3-5",
      [
        "What's that verse, is it Proverbs where it's like the man who has many children is like",
        "a man who has a quiver full of arrows that he shoots out into the world?",
        "I think that's a loose translation.",
      ],
    ],
  ])("is kept when %s", async (_, reference, said) => {
    expect(await keeps(reference, ...said)).toBe(true);
  });

  it.each([
    [
      "general theology in the faith's everyday words",
      "Ephesians 2:8-9",
      [
        "We believe salvation is a gift, and it's by grace, and it's through faith,",
        "and our works don't save us. That's the gospel.",
      ],
    ],
    [
      "a doctrine the passage also holds (Episode 3, 27:39)",
      "Hebrews 9:15",
      ["free from the presence of sin", "with Christ as our eternal mediator."],
    ],
    [
      "a call to repent (Episode 3, 30:33)",
      "Acts 2:38",
      ["But if you repent, you have life, you have forgiveness."],
    ],
    [
      "a passage that only fits the theme (Episode 3, 23:26)",
      "Proverbs 2:6",
      ["Is a lack of knowledge, lack of understanding of who God is. Yeah."],
    ],
    [
      "a passage on the same subject",
      "Proverbs 22:6",
      ["I want to raise my kids so they still go to church when they're old."],
    ],
    [
      "the wrong passage",
      "Psalm 127:3-5",
      ["My people perish for lack of knowledge."],
    ],
    [
      "one word of it, however rare",
      "Psalm 127:3-5",
      ["Robin Hood had a quiver, and a quiver is handy."],
    ],
    ["unrelated speech", "Hosea 4:6", ["I signed a petition about Walmart."]],
  ])("is left out for %s", async (_, reference, said) => {
    expect(await keeps(reference, ...said)).toBe(false);
  });

  it("is left out when its words are said too far apart to be an echo", async () => {
    const filler = "and then we all went down to the shop to get some coffee";
    expect(
      await keeps("Psalm 127:3-5", "He had a quiver", filler, "and some arrows")
    ).toBe(false);
  });
});
