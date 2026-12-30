import { americanSpellings } from "@/lib/british-spelling";

const british = (text: string) =>
  americanSpellings(text).map((found) => found.british);

describe("americanSpellings", () => {
  it("names each American spelling with its British one, in order", () => {
    expect(
      americanSpellings("Humor is a gift, and we honor it with humor.")
    ).toEqual([
      { american: "Humor", british: "Humour" },
      { american: "honor", british: "honour" },
      { american: "humor", british: "humour" },
    ]);
  });

  it.each([
    ["theology-and-humor", "humour"],
    ["the Savior's favorites", "Saviour", "favourites"],
    ["dishonorable and unfavorable", "dishonourable", "unfavourable"],
    ["a neighborhood of laborers", "neighbourhood", "labourers"],
    ["He organizes; she italicized", "organises", "italicised"],
    ["the organization's baptizing", "organisation", "baptising"],
    ["Judaizers analyzed it", "Judaisers", "analysed"],
    [
      "marveled, counseling, worshipers",
      "marvelled",
      "counselling",
      "worshippers",
    ],
    ["the center of the theater", "centre", "theatre"],
    ["centered on a scepter, centering", "centred", "sceptre", "centring"],
    ["in defense of offenses", "defence", "offences"],
    ["HUMOR in COLOR", "HUMOUR", "COLOUR"],
    ["a poetic license, stigmatizing", "licence", "stigmatising"],
    ["toward a graying skeptic", "towards", "greying", "sceptic"],
    ["skillful, fulfills, fulfillment", "skilful", "fulfils", "fulfilment"],
  ])("finds the American spellings in %j", (text, ...expected) => {
    expect(british(text)).toEqual(expected);
  });

  it("keeps the licence and the practice apart from what's licensed and practised", () => {
    expect(british("He had a license to mock, the fool's license.")).toEqual([
      "licence",
      "licence",
    ]);
    expect(british("We practice what they practiced.")).toEqual([
      "practise",
      "practised",
    ]);
    expect(
      british(
        "The licensed fool's licence, put into practice. They license it."
      )
    ).toEqual([]);
    expect(
      british("The king licenses his fool, from theory to practice.")
    ).toEqual([]);
  });

  it("tells practice as a question's subject from what somebody does", () => {
    expect(
      british("You can practice daily, and I should practice my fall.")
    ).toEqual(["practise", "practise"]);
    expect(
      british(
        "Can practice make perfect? How could practice hurt? So will practice help?"
      )
    ).toEqual([]);
    expect(
      british(
        "What time will practice start? What good will practice do you? How much could practice help? What else can practice teach us? Daily practice can't hurt, nor will practice, prayer or patience."
      )
    ).toEqual([]);
  });

  it.each([
    "The king will license a fool, and no one else may license him.",
    "Should the church license preachers? The bishops license some.",
    "From theory to practice is a short step, and the key to practice is patience.",
    "No king may license for gain. Can the state license, or forbid, a fool?",
    "The humoral theory of medicine.",
    "Humour, colour and honour; organise, recognised, travelling.",
    // Spelled alike on both sides, though their family isn't.
    "A humorous, vigorous, laborious and honorary glamorous fool.",
    "The size of the prize: seize it, rise, and capsize wisely.",
    "Afterwards he entered the tower, rivers and all.",
    "Modern models travel; the travels of a counsel.",
  ])("finds none in %j", (text) => {
    expect(americanSpellings(text)).toEqual([]);
  });

  it("leaves web addresses alone", () => {
    expect(
      americanSpellings("See https://example.com/color/humor.html for more.")
    ).toEqual([]);
  });

  it("keeps an official name's own spelling, and only there", () => {
    expect(
      british("Center Church is at the center, by a Creative Commons license.")
    ).toEqual(["centre"]);
  });
});
