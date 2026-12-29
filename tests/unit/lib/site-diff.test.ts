/**
 * @jest-environment node
 */
import { changedWords, compareSites } from "@/lib/site-diff";

// Build IDs as Next makes them.
const BEFORE = "hCrNpYhxvPHYcJBthznjU";
const AFTER = "v-X9zpOHXBnTubhDmTvL_";

const page = (body: string, head = "<title>A page</title>") =>
  `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

/** A built site's files: its build ID's own folder, and `files`. */
const site = (buildId: string, files: Record<string, string> = {}) =>
  new Map(
    Object.entries({
      [`_next/static/${buildId}/_buildManifest.js`]: "self.x=1",
      ...files,
    })
  );

/** What compareSites finds between two builds holding these files. */
const compare = (
  before: Record<string, string>,
  after: Record<string, string>
) => compareSites(site(BEFORE, before), site(AFTER, after));

describe("changedWords", () => {
  const words = (
    before: Record<string, string>,
    after: Record<string, string>
  ) => changedWords(site(BEFORE, before), site(AFTER, after));
  // latin1, as the script reads a file.
  const latin1 = (text: string) => Buffer.from(text).toString("latin1");

  it("counts the words that came and went, on the pages they did", () => {
    expect(
      words(
        { "a.html": page("<p>Humor and more humor</p>"), "b.html": page("B") },
        { "a.html": page("<p>Humour and more humour</p>"), "b.html": page("B") }
      )
    ).toEqual([
      {
        pages: ["a.html"],
        gone: ["Humor", "humor"],
        came: ["Humour", "humour"],
      },
    ]);
  });

  it("puts pages that changed alike together, and says how often", () => {
    const pages = (word: string) => ({
      "a.html": page(`<p>A ${word}</p><footer>${word}</footer>`),
      "b.html": page(`<p>B ${word}</p><footer>${word}</footer>`),
    });
    expect(words(pages("theology-and-humor"), pages("old"))).toEqual([
      {
        pages: ["a.html", "b.html"],
        gone: ["theology-and-humor ×2"],
        came: ["old ×2"],
      },
    ]);
  });

  it.each([
    ["alt text", page('<img alt="graying" src="/x.webp">')],
    ["a label", page('<button aria-label="graying"></button>')],
    ["a hint", page('<input placeholder="graying">')],
    ["the tab title", page("", "<title>graying</title>")],
    ["a description", page("", '<meta name="description" content="graying">')],
    [
      "structured data",
      page('<script type="application/ld+json">{"name":"graying"}</script>'),
    ],
  ])("reads the words in %s", (_, before) => {
    expect(
      words(
        { "a.html": before },
        { "a.html": before.replace("graying", "grey") }
      )
    ).toEqual([{ pages: ["a.html"], gone: ["graying"], came: ["grey"] }]);
  });

  it("keeps an accented word whole", () => {
    expect(
      words(
        { "a.html": page(latin1("<p>Stanczyk’s</p>")) },
        { "a.html": page(latin1("<p>Stańczyk’s</p>")) }
      )
    ).toEqual([
      { pages: ["a.html"], gone: ["Stanczyk’s"], came: ["Stańczyk’s"] },
    ]);
  });

  it("passes over code, classes, addresses and words only moved", () => {
    const of = (cls: string, code: string, src: string, body: string) =>
      page(
        `<p class="${cls}">${body}</p><script>${code}</script><img alt="" src="${src}">`,
        `<style>${cls}</style><meta property="og:image" content="https://a.test/${src}">`
      );
    expect(
      words(
        { "a.html": of("red", "one()", "x.png", "one two") },
        { "a.html": of("blue", "two()", "y.png", "two one") }
      )
    ).toEqual([]);
  });

  it("counts a change of punctuation, and of an address a visitor reads", () => {
    expect(
      words(
        { "a.html": page("<p>Hear ye. https://a.test/x</p>") },
        { "a.html": page("<p>Hear ye! https://b.test/x</p>") }
      )
    ).toEqual([
      {
        pages: ["a.html"],
        gone: ["ye.", "https://a.test/x"],
        came: ["ye!", "https://b.test/x"],
      },
    ]);
  });

  it("reads JSON's words as they're shown, and not its addresses", () => {
    const data = (text: string, file: string) =>
      page(
        `<script type="application/ld+json">${JSON.stringify({ about: [text], image: file, url: `https://a.test/${file}` })}</script>`,
        `<meta name="viewport" content="${file}">`
      );
    expect(
      words(
        { "a.html": data("Hear\nhumor", "/x.png") },
        { "a.html": data("Hear\nhumour", "/y.png") }
      )
    ).toEqual([{ pages: ["a.html"], gone: ["humor"], came: ["humour"] }]);
  });

  it("gives a page only one side has all its words", () => {
    expect(words({}, { "new.html": page("Hear ye", "") })).toEqual([
      { pages: ["new.html (only after)"], gone: [], came: ["Hear", "ye"] },
    ]);
  });
});

describe("compareSites", () => {
  it("finds two builds of the same site the same, whatever their build IDs", () => {
    const about = (id: string) => ({
      "about.html": page(`<p>About</p><script>"${id}"</script>`),
    });
    expect(compare(about(BEFORE), about(AFTER))).toEqual({
      identical: 2,
      rearranged: [],
      different: [],
    });
  });

  // The same page as two builds of the same source made it (2026-12-15):
  // React numbers its data's rows as they finish, gives a value its own row
  // or writes it in place, and splits the stream into scripts anywhere. "T"
  // starts a text row, with its length in hex and no line break after it.
  const ONE = [
    '1:I[5,["$2"],"Menu"]\n2:"/a.js"\n',
    '3:T5,M1 2z4:["$","p",null,{"d":"$3","children":["$","$L1",null,{"n":7}]}]\n',
  ];
  const TWO = [
    '9:T5,M1 2z1:"/a.js"\n4:["$","$La",null,{"n":7}]\na:I[5,["$1"],"Me',
    'nu"]\n3:["$","p",null,{"d":"$9","children":"$4"}]\n',
  ];
  const stream = (chunks: string[]) =>
    chunks
      .map(
        (c) => `<script>self.__next_f.push([1,${JSON.stringify(c)}])</script>`
      )
      .join("");

  it("sets apart a page whose data, code and tags are only arranged anew", () => {
    const chunk = (n: number) => `<script src="/${n}.js" async=""></script>`;
    expect(
      compare(
        {
          "a.html": page(
            `<p>A</p>${chunk(1)}${chunk(2)}${stream(ONE)}`,
            '<title>A</title><meta name="b">'
          ),
          "a.txt": ONE.join(""),
          "a/__next._full.txt": ONE.join(""),
        },
        {
          "a.html": page(
            `${chunk(2)}<p>A</p>${stream(TWO)}${chunk(1)}`,
            '<meta name="b"><title>A</title>'
          ),
          "a.txt": TWO.join(""),
          "a/__next._full.txt": TWO.join(""),
        }
      )
    ).toEqual({
      identical: 1,
      rearranged: ["a.html", "a.txt", "a/__next._full.txt"],
      different: [],
    });
  });

  it.each([
    ["a string", "Menu", "Mend"],
    ["a number", '"n":7', '"n":8'],
    ["a text row", "M1 2z", "M1 3z"],
  ])("names page data that changed %s", (_, was, is) => {
    const changed = ONE.map((chunk) => chunk.replace(was, is));
    expect(
      compare(
        { "a.html": page(stream(ONE)), "a.txt": ONE.join("") },
        { "a.html": page(stream(changed)), "a.txt": changed.join("") }
      ).different
    ).toEqual(["a.html (data)", "a.txt"]);
  });

  it.each([
    [
      "to one found elsewhere",
      '["/gallery","/episodes"]',
      '["/gallery","/gallery"]',
    ],
    [
      "by trading with another name's",
      '{"a":true,"b":false}',
      '{"a":false,"b":true}',
    ],
    ["by losing one of two", '["x","x"]', '["x"]'],
    ["by renaming a list", '{"a":[1]}', '{"b":[1]}'],
    ["by losing a named row", '{"a":"$2","b":1}\n2:[3]', '{"b":1}\n2:[3]'],
  ])("names page data whose value changed %s", (_, was, is) => {
    const data = (value: string) => ({
      "a.html": page(""),
      "a.txt": `1:${value}\n`,
    });
    expect(compare(data(was), data(is)).different).toEqual(["a.txt"]);
  });

  const THEME = "<script>theme()</script>";
  const CSS = ["1", "2"].map((n) => `<link rel="stylesheet" href="/${n}.css">`);
  const LD = '<script type="application/ld+json">';
  it.each([
    ["body", page("<p>One</p>"), page("<p>Two</p>")],
    ["body", page(`${LD}1</script>`), page(`${LD}2</script>`)],
    ["head", page("", "<title>1</title>"), page("", "<title>2</title>")],
    [
      "head",
      page("", '<meta name="b">'),
      page("", '<meta name="b"><meta name="b">'),
    ],
    ["head", page(""), page("").replace("<html>", '<html lang="fr">')],
    ["head", page(""), page("").replace("<!DOCTYPE html>", "")],
    ["head", page("", THEME), page("")],
    ["body", page("", THEME), page(THEME)],
    ["head", page("", THEME + CSS[0]), page("", CSS[0] + THEME)],
    ["head", page("", CSS[0] + CSS[1]), page("", CSS[1] + CSS[0])],
    [
      "scripts",
      page('<script src="/1.js"></script>'),
      page('<script src="/2.js"></script>'),
    ],
    [
      "scripts",
      page("", '<link rel="preload" as="script" href="/1.js">'),
      page("", '<link rel="preload" as="script" href="/2.js">'),
    ],
  ])("says a page's %s changed", (part, before, after) => {
    expect(
      compare({ "a.html": before }, { "a.html": after }).different
    ).toEqual([`a.html (${part})`]);
  });

  it("names any other file that changed, or that one side lacks", () => {
    expect(
      compare(
        {
          "_next/static/chunks/1.js": "one",
          "a.txt": "1:one",
          "old.png": "1",
          "robots.txt": "A\nB",
        },
        {
          "_next/static/chunks/1.js": "two",
          "a.txt": "1:two",
          "new.png": "1",
          "robots.txt": "B\nA",
        }
      ).different
    ).toEqual([
      "_next/static/chunks/1.js",
      "a.txt",
      "new.png (only after)",
      "old.png (only before)",
      "robots.txt",
    ]);
  });

  it("leaves the version and commit out of the build manifest", () => {
    const manifest = (
      version: string,
      commit: string | null,
      guid: string
    ) => ({
      "build-manifest.json": JSON.stringify({
        newestEpisodeGuid: guid,
        commit,
        version,
      }),
    });
    const before = manifest("1.1.8", "c1", "guid-1");
    expect(compare(before, manifest("1.1.9", null, "guid-1"))).toMatchObject({
      identical: 2,
      different: [],
    });
    expect(
      compare(before, manifest("1.1.9", null, "guid-2")).different
    ).toEqual(["build-manifest.json"]);
  });

  it("refuses a folder that isn't a built site", () => {
    expect(() => compareSites(site(BEFORE), new Map([["a.html", ""]]))).toThrow(
      "The after folder isn't a built site: it has no _next/static/<build ID>/_buildManifest.js"
    );
  });
});
