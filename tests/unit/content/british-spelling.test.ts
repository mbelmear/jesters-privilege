import { americanSpellings, KEPT_SPELLINGS } from "@/lib/british-spelling";
import { findText } from "@/lib/content";
import { content } from "@/content";
import { lexicon } from "@/content/lexicon";
import { styleguide } from "@/content/styleguide";

// The site's own words are spelled the British way (AGENTS.md, Content). A
// spelling that is right as it stands, in an official name or a named source's
// own words, goes in KEPT_SPELLINGS with why.
const texts = findText({ content, styleguide, lexicon });

describe("the content files' spelling", () => {
  it("is British", () => {
    const american = texts.flatMap((text) =>
      americanSpellings(text).map(
        (found) => `${found.american} → ${found.british}, in "${text}"`
      )
    );

    expect(american).toEqual([]);
  });

  it("keeps Crossway's notice as Crossway words it", () => {
    const notice = content.shell.footer.esvNotice.text;

    expect(notice).toContain("Creative Commons license");
    expect(americanSpellings(notice)).toEqual([]);
    expect(americanSpellings("made public by a license")).toHaveLength(1);
  });

  it("keeps a quotation only while the content still holds it", () => {
    const gone = KEPT_SPELLINGS.quotations.filter(
      (quotation) => !texts.some((text) => text.includes(quotation))
    );

    expect(gone).toEqual([]);
  });
});
