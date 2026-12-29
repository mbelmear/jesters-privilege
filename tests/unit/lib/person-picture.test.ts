import {
  filesNamed,
  headCrop,
  parseHead,
  personPictureEntry,
  pictureRights,
  sameTerms,
} from "@/lib/person-picture";
import type { CommonsFile } from "@/lib/commons";

// Made up.
const file = (license: string, title = "File:Someone.jpg"): CommonsFile => ({
  fileTitle: title,
  downloadUrl: "https://upload.wikimedia.org/someone.jpg",
  pageUrl: "https://commons.wikimedia.org/wiki/File:Someone.jpg",
  width: 1000,
  height: 1250,
  license,
  artist: "A. Photographer",
  date: "2010-10-20 18:21:46",
});

describe("filesNamed", () => {
  const named = (text: string, linked: string[], fileTitle = "File:This.jpg") =>
    filesNamed({ file: { fileTitle }, text, linked });

  // Each with the page's own line, and some of the files Commons listed for it,
  // on 2026-12-29.
  it.each([
    [
      "a photo, past the licence's icons",
      "|source=[[:File:PMD_JohnsGospel.jpg]]\n|other versions={{Cropped|PMD_JohnsGospel.jpg}}",
      ["File:PMD JohnsGospel.jpg", "File:Cc-by new white.svg"],
      ["File:PMD JohnsGospel.jpg"],
    ],
    [
      "a video",
      "{{Extracted from|1=Remise de la médaille Fields à Maryam Mirzakhani.webm}}",
      ["File:Remise de la médaille Fields à Maryam Mirzakhani.webm"],
      ["File:Remise de la médaille Fields à Maryam Mirzakhani.webm"],
    ],
    [
      "a PDF",
      "{{Extracted from|Ashburton•Scotter•1972.pdf}}",
      ["File:Ashburton•Scotter•1972.pdf", "File:Extracted image icon.svg"],
      ["File:Ashburton•Scotter•1972.pdf"],
    ],
    [
      "nothing, where a museum's template shows its building",
      "{{Institution:Veste Coburg}}",
      ["File:VesteCoburg1900Fuerstenbau.jpg"],
      [],
    ],
  ])("finds %s", (_, text, linked, files) => {
    expect(named(text, linked)).toEqual({
      files,
      crops: [],
      unlinked: [],
    });
  });

  // Made up, in the forms Commons pages use.
  it.each([
    [
      "with quotation marks",
      '[[File:Gaga "The Fame".jpg]]',
      'File:Gaga "The Fame".jpg',
    ],
    [
      "with an equals sign",
      "{{Derived from|A.jpg|VE Standard==.JPG}}",
      "File:VE Standard==.JPG",
    ],
    [
      "under another language's prefix",
      "[[Datei:A_b.jpg|mini]]",
      "File:A b.jpg",
    ],
    ["with its first letter small", "{{DF|a b.jpg}}", "File:A b.jpg"],
    ["with an entity in it", "[[File:Q&amp;A.jpg]]", "File:Q&A.jpg"],
  ])("finds a name %s", (_, text, title) => {
    expect(named(text, [title]).files).toEqual([title]);
  });

  // Made up, but for their forms: Commons lists no link for any.
  it.each([
    "https://commons.wikimedia.org/wiki/File:A%20b_c.jpg",
    "(see http://commons.wikimedia.org/wiki/Image:A_b_c.jpg)",
    "[https://commons.wikimedia.org/w/index.php?title=File:A_b_c.jpg&oldid=5 it]",
    "https://upload.wikimedia.org/wikipedia/commons/6/6f/A_b_c.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/A_b_c.jpg/800px-A_b_c.jpg",
  ])("finds the address %s", (text) => {
    expect(named(text, [])).toEqual({
      files: ["File:A b c.jpg"],
      crops: [],
      unlinked: [],
    });
  });

  // Made up.
  it.each([
    ["Cropped from Charlie Kirk.jpg", [], ["Cropped from Charlie Kirk.jpg"]],
    ["{{Extracted from|Kirk.jpg}}", [], ["Kirk.jpg"]],
    ["Cropped from Drawing.svg", [], ["Cropped from Drawing.svg"]],
    ["https://example.com/Irk.jpg", [], ["Irk.jpg"]],
    [
      "https://commons.wikimedia.org/wiki/File:A_one.jpg<br>Other.jpg",
      [],
      ["Other.jpg"],
    ],
    [
      "From A one.jpg and Other person.jpg [[File:A one.jpg]]",
      ["File:A one.jpg"],
      ["From A one.jpg and Other person.jpg"],
    ],
  ])("says what of %s it can't tell is linked", (text, linked, unlinked) => {
    expect(named(text, linked, "File:Charlie Kirk (b).jpg").unlinked).toEqual(
      unlinked
    );
    expect(named(text, linked, "File:Irk.jpg").unlinked).toEqual(unlinked);
  });

  // Made up, as Commons links a gallery's lines.
  it("lists none for a gallery's lines", () => {
    expect(
      named("<gallery>\nA one.jpg|First\nFile:B two.jpg\n</gallery>", [
        "File:A one.jpg",
        "File:B two.jpg",
      ])
    ).toEqual({
      files: ["File:A one.jpg", "File:B two.jpg"],
      crops: [],
      unlinked: [],
    });
  });

  it("keeps an address's own brackets, not its sentence's", () => {
    expect(
      named("(https://commons.wikimedia.org/wiki/File:A_(b).jpg).", []).files
    ).toEqual(["File:A (b).jpg"]);
  });

  it("says what looks like a file and has no link", () => {
    expect(
      named("Cropped from Their Portrait.jpg; see [[File:Other one.jpg]]", [
        "File:Other one.jpg",
      ])
    ).toEqual({
      files: ["File:Other one.jpg"],
      crops: [],
      unlinked: ["Cropped from Their Portrait.jpg"],
    });
  });

  it("sets apart the crops made from this file, as its page says", () => {
    expect(
      named(
        "{{Image extracted|1=Charlie Kirk (cropped2).jpg}}{{Extracted from|1=Charlie Kirk.jpg}}",
        ["File:Charlie Kirk (cropped2).jpg", "File:Charlie Kirk.jpg"]
      )
    ).toEqual({
      files: ["File:Charlie Kirk.jpg"],
      crops: ["File:Charlie Kirk (cropped2).jpg"],
      unlinked: [],
    });
  });

  // "Extracted Image" means from, and "Extracted image" to.
  it("tells the two templates that differ by one capital apart", () => {
    expect(named("{{Extracted Image|A.jpg}}", ["File:A.jpg"]).files).toEqual([
      "File:A.jpg",
    ]);
    expect(named("{{Extracted image|A.jpg}}", ["File:A.jpg"]).crops).toEqual([
      "File:A.jpg",
    ]);
  });

  it("leaves out the file itself", () => {
    expect(named("[[File:This.jpg]]", ["File:This.jpg"]).files).toEqual([]);
  });
});

describe("sameTerms", () => {
  // PMD JohnsGospel (crop).jpg said CC BY 4.0 on 2026-12-29, and the photo it
  // was cut from CC BY-SA 4.0.
  it("refuses a file whose page names one under another licence, naming both", () => {
    expect(() =>
      sameTerms(file("CC BY 4.0", "File:PMD JohnsGospel (crop).jpg"), [
        file("CC BY-SA 4.0", "File:PMD JohnsGospel.jpg"),
      ])
    ).toThrow(
      'File:PMD JohnsGospel (crop).jpg says "CC BY 4.0", but its page leads to File:PMD JohnsGospel.jpg, which says "CC BY-SA 4.0". A crop can\'t change its original\'s licence, so if it was cut from that, use that; if not, use another picture.'
    );
  });

  it.each([
    ["CC BY 2.0", "CC BY 2.0"],
    ["CC0", "Public domain"],
    ["Public domain", "CC0"],
    ["CC BY-SA 2.0", "Public domain"],
  ])("passes %s beside %s", (license, other) => {
    expect(() => sameTerms(file(license), [file(other)])).not.toThrow();
  });

  it.each([
    ["Public domain", "CC BY 2.0"],
    ["CC BY 2.0", "CC BY-SA 2.0"],
    ["CC BY-SA 4.0", "CC BY-SA 3.0 de"],
  ])("refuses %s beside %s", (license, other) => {
    expect(() => sameTerms(file(license), [file(other)])).toThrow(
      "can't change its original's licence"
    );
  });

  it("passes a file that names no other", () => {
    expect(() => sameTerms(file("CC BY 2.0"), [])).not.toThrow();
  });
});

describe("pictureRights", () => {
  it.each([
    ["Public domain", "Public domain"],
    ["CC0", "CC0"],
    // As Commons gave it for Cornelius Van Til.jpg, 2026-12-29.
    ["Copyrighted free use", "Free use"],
    ["CC BY-SA 3.0", "CC BY-SA 3.0"],
  ])("takes %s", (license, rights) => {
    expect(pictureRights(file(license))).toBe(rights);
  });

  it.each(["CC BY-NC 2.0", "CC BY 3.0", "Fair use"])(
    "refuses %s, saying where the ones it takes are",
    (license) => {
      expect(() => pictureRights(file(license))).toThrow(
        `File:Someone.jpg is under "${license}", which a Person card can't credit; src/lib/people.ts lists what it can (CC_LICENCES)`
      );
    }
  );
});

describe("the crop", () => {
  it("reads its centre and height as fractions of the file", () => {
    expect(parseHead("0.5,0.4,0.6")).toEqual({ x: 0.5, y: 0.4, height: 0.6 });
  });

  it.each([
    "0.5,0.4",
    "a,b,c",
    " ,0.5,0.5",
    "0.5,0.4,0.6,1",
    "0.5,0.4,0",
    "0.5,0.4,1.1",
    "1.5,0.4,0.6",
    "",
  ])('refuses "%s"', (arg) => {
    expect(() => parseHead(arg)).toThrow(/^--head is x,y,height/);
  });

  it("is 4 wide to 5 tall, around the head", () => {
    expect(
      headCrop({ width: 1000, height: 1000 }, { x: 0.5, y: 0.4, height: 0.5 })
    ).toEqual({ left: 300, top: 150, width: 400, height: 500 });
  });

  it("stays inside the file at its edge", () => {
    expect(
      headCrop({ width: 1000, height: 1000 }, { x: 0.05, y: 0.02, height: 0.5 })
    ).toEqual({ left: 0, top: 0, width: 400, height: 500 });
  });

  it("refuses one that keeps too little of the file to look like anyone", () => {
    expect(() =>
      headCrop({ width: 1000, height: 1000 }, { x: 0.5, y: 0.5, height: 0.05 })
    ).toThrow(
      "--head keeps only 40 pixels across, too few for a picture saved at 336"
    );
  });

  it("refuses a height the file is too narrow for, giving the most it can be", () => {
    expect(() =>
      headCrop({ width: 600, height: 1000 }, { x: 0.5, y: 0.5, height: 0.9 })
    ).toThrow(
      "a 600×1000 file is too narrow for that height; use at most 0.75"
    );
  });
});

describe("personPictureEntry", () => {
  it("credits a Creative Commons photo to its photographer, leaving the alt text to write", () => {
    expect(personPictureEntry("some-one", file("CC BY 2.0"))).toBe(
      [
        "    picture: {",
        '      src: "/people/some-one.webp",',
        '      alt: "",',
        '      credit: "Photo: A. Photographer, 2010",',
        '      source: "https://commons.wikimedia.org/wiki/File:Someone.jpg",',
        '      rights: "CC BY 2.0",',
        "    },",
      ].join("\n")
    );
  });

  it("gives a public-domain picture its maker and date as Commons does, to check", () => {
    const painting = { ...file("Public domain"), date: "circa 1645" };
    expect(personPictureEntry("some-one", painting)).toContain(
      'credit: "A. Photographer, circa 1645"'
    );
  });

  it("leaves the credit empty when Commons names nobody", () => {
    const nameless = { ...file("Public domain"), artist: undefined };
    expect(personPictureEntry("some-one", nameless)).toContain('credit: ""');
  });
});
