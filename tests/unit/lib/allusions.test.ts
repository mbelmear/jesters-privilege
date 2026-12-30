/**
 * @jest-environment node
 */
import { checkScriptureNotes } from "@/lib/margin-notes";
import { parseReference, type FoundPassage } from "@/lib/passage";

// What the guard makes of a note on a passage someone alludes to: neither names
// nor quotes. Speech with an Episode beside it is that Episode's; the rest is
// made up, as anyone might say it. The passages are the World English Bible's
// or the King James's, both in the public domain, since the ESV's text stays
// out of the repo (ADR 0006).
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
  "Ephesians 5:25":
    "Husbands, love your wives, even as Christ also loved the assembly and gave himself up for her,",
  "1 Timothy 2:13-14":
    "For Adam was formed first, then Eve. Adam wasn’t deceived, but the woman, being deceived, has fallen into disobedience;",
  "Colossians 1:11":
    "strengthened with all power, according to the might of his glory, for all endurance and perseverance with joy,",
  "Proverbs 22:2":
    "The rich and the poor have this in common: The LORD is the maker of them all.",
  "John 8:41":
    "You do the works of your father.” They said to him, “We were not born of sexual immorality. We have one Father, God.”",
  "John 10:16":
    "I have other sheep which are not of this fold. I must bring them also, and they will hear my voice. They will become one flock with one shepherd.",
  "1 Peter 5:2":
    "Shepherd the flock of God which is among you, exercising the oversight, not under compulsion, but voluntarily; not for dishonest gain, but willingly;",
  "Isaiah 40:8":
    "The grass withers, the flower fades; but the word of our God stands forever.",
  // Made up but for its opening, with words nobody says between its ends.
  "Proverbs 27:17": `Iron sharpens iron; ${"so it is said ".repeat(10)}with an anvil and a hammer.`,
  "Hosea 4:1-10":
    "My people are destroyed for lack of knowledge. Because you have rejected knowledge, I will also reject you, that you may be no priest to me.",
  "Hosea 4:6-5:1":
    "My people are destroyed for lack of knowledge. Because you have rejected knowledge, I will also reject you, that you may be no priest to me.",
  "Hosea 4:1-11":
    "My people are destroyed for lack of knowledge. Because you have rejected knowledge, I will also reject you, that you may be no priest to me.",
  "Hosea 4":
    "My people are destroyed for lack of knowledge. Because you have rejected knowledge, I will also reject you, that you may be no priest to me.",
};

// Made up in the shape esvLookup (src/worker/adapters.ts) returns, around the
// wording above.
function found(reference: string): FoundPassage | null {
  const text = PASSAGES[reference];
  const asked = parseReference(reference);
  if (text === undefined || asked === null) return null;
  const { from, fromVerse = 1, to, toVerse } = asked;
  return {
    reference,
    html: `<p><b class="chapter-num">${from}:${fromVerse}&nbsp;</b>${text} (ESV)</p>`,
    first: { chapter: from, verse: fromVerse },
    // A whole chapter's last verse, here Hosea 4's.
    last:
      to !== undefined && toVerse !== undefined
        ? { chapter: to, verse: toVerse }
        : {
            chapter: from,
            verse: asked.fromVerse === undefined ? 19 : (to ?? fromVerse),
          },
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
    [
      "echoed in three words, none beside another (Episode 2, 40:42)",
      "Isaiah 40:8",
      [
        "It either stands, as we would say, or it withers and in the end fades.",
      ],
    ],
    [
      "one of as many as ten verses",
      "Hosea 4:1-10",
      ["My people perish for lack of knowledge."],
    ],
    [
      "quoted in a few of its own words (Episode 1, 27:43)",
      "1 Peter 5:2",
      ["Just shepherd your own flock.", "Shepherd the flock, he says."],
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
    [
      "husbands and wives in general",
      "Ephesians 5:25",
      ["Husbands and wives should pray together."],
    ],
    [
      "two people named together",
      "1 Timothy 2:13-14",
      ["Adam and Eve were real people in a real garden."],
    ],
    [
      "two virtues named together",
      "Colossians 1:11",
      ["Joy and endurance are hard for me."],
    ],
    [
      "two opposites named together",
      "Proverbs 22:2",
      ["The church has rich and poor people in it."],
    ],
    [
      "a sin named",
      "John 8:41",
      ["Sexual immorality and adultery are serious sins."],
    ],
    [
      "a passage with the same picture as the right one (Episode 1, 27:43)",
      "John 10:16",
      ["Just shepherd your own flock.", "Shepherd the flock, he says."],
    ],
    [
      "two things offered as a choice",
      "Psalm 127:3-5",
      ["Would you rather have a quiver or arrows?"],
    ],
    [
      "words the passage has far apart",
      "Proverbs 27:17",
      ["We had iron, then later an anvil, then at last a hammer."],
    ],
    [
      "one of more than ten verses",
      "Hosea 4:1-11",
      ["My people perish for lack of knowledge."],
    ],
    [
      "one of a few verses that run into the next chapter",
      "Hosea 4:6-5:1",
      ["My people perish for lack of knowledge."],
    ],
    [
      "a whole chapter, when only a verse of it is echoed",
      "Hosea 4",
      ["My people perish for lack of knowledge."],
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
    expect(
      await keeps("Isaiah 40:8", "It stands", filler, "it withers and it fades")
    ).toBe(false);
  });
});
