/**
 * @jest-environment node
 */
import { findCovers, type CoverFiles } from "@/lib/book-covers";
import type { SavedBook } from "@/lib/book-cards";
import { fetchWithTimeout } from "@/lib/download";
import {
  fakeFetch,
  madeUpResponse,
  recordedResponse,
  type FetchAnswer,
} from "../../fake-fetch";

const abolition: SavedBook = {
  title: "The Abolition of Man",
  author: "C.S. Lewis",
  url: "https://www.example.com/dp/B0ABC?ref=dan",
};
const NAME = "example-com-dp-B0ABC-ref-dan";

// From Open Library's answer of 2026-12-21 for "The Abolition of Man" by
// "C. S. Lewis", made up only in its order: here the books that aren't it
// come first.
const ABOLITION = madeUpResponse({
  numFound: 16,
  docs: [
    {
      author_name: ["C. S. Lewis"],
      title: "The abolition of man (Macmillan paperbacks)",
    },
    {
      author_name: ["C. S. Lewis", "Robert Whitfield"],
      cover_i: 11515173,
      title: "The Abolition of Man & the Great Divorce",
    },
    {
      author_name: ["C. S. Lewis"],
      cover_i: 6379595,
      title: "The Abolition of Man",
    },
    {
      author_name: ["C. S. Lewis"],
      cover_i: 13171361,
      title: "The Abolition of Man",
    },
  ],
});
// Its whole answer for "Concise Systematic Theology" by "John Frame".
const NOTHING = recordedResponse("2026-12-21", {
  numFound: 0,
  start: 0,
  numFoundExact: true,
  num_found: 0,
  documentation_url: "https://openlibrary.org/dev/docs/api/search",
  q: "",
  offset: null,
  docs: [],
});
// What covers.openlibrary.org answers, asked with default=false, for a cover
// it lacks: no body.
const NO_COVER = recordedResponse("2026-12-21", "", { status: 404 });

const IMAGE = "an image";
const image = madeUpResponse(IMAGE);

// One of Open Library's books, made up in its search's format.
const found = (doc: {
  title: string;
  subtitle?: string;
  author_name?: string[];
}) => madeUpResponse({ docs: [{ cover_i: 7, ...doc }] });

function shelf(overrides: Record<string, string> = {}) {
  const saved: Record<string, string> = {};
  const files: CoverFiles = {
    overrides: async () => Object.keys(overrides),
    readOverride: async (file) => new TextEncoder().encode(overrides[file]),
    save: async (name, bytes) => {
      const text = new TextDecoder().decode(bytes);
      if (text === "not an image") return null;
      saved[name] = text;
      return { src: `/covers/${name}.webp`, width: 200, height: 300 };
    },
  };
  return { files, saved };
}

async function lookUp(
  books: readonly SavedBook[],
  {
    search = NOTHING,
    cover = () => image,
    overrides = {},
  }: {
    search?: FetchAnswer | (() => FetchAnswer);
    cover?: (url: string) => FetchAnswer;
    overrides?: Record<string, string>;
  } = {}
) {
  const { files, saved } = shelf(overrides);
  const fetch = fakeFetch((url) =>
    url.startsWith("https://openlibrary.org/search.json?")
      ? typeof search === "function"
        ? search()
        : search
      : cover(url)
  );
  const log: string[] = [];
  const covers = await findCovers(books, {
    files,
    openLibrary: fetchWithTimeout,
    warn: (message) => log.push(message),
  });
  const asked = fetch.mock.calls.map(([url]) => String(url));
  return { covers, saved, log, asked };
}

const missed = (title: string, name: string) =>
  `No cover found for "${title}", so its Book card goes without one. To give it one, add an image named ${name}.jpg (or .png or .webp) to src/content/book-covers/`;

afterEach(() => {
  jest.restoreAllMocks();
});

describe("findCovers", () => {
  it("uses Open Library's cover of the same book, saved into the site", async () => {
    const { covers, saved, log, asked } = await lookUp([abolition], {
      search: ABOLITION,
    });
    expect([...covers]).toEqual([
      [
        abolition.url,
        {
          src: `/covers/${NAME}.webp`,
          width: 200,
          height: 300,
          fromOpenLibrary: true,
        },
      ],
    ]);
    expect(saved).toEqual({ [NAME]: IMAGE });
    expect(log).toEqual([]);
    const { searchParams } = new URL(asked[0]);
    expect(searchParams.get("title")).toBe("The Abolition of Man");
    expect(searchParams.get("author")).toBe("C.S. Lewis");
    expect(asked.slice(1)).toEqual([
      "https://covers.openlibrary.org/b/id/6379595-L.jpg?default=false",
    ]);
  });

  it("gives a book Open Library lacks no cover, and the log says how to add one", async () => {
    const frame = {
      title: "Concise Systematic Theology",
      author: "John Frame",
      url: "https://www.amazon.com/dp/B0C9N1DB9N?plpRedirect=mhFallback&ref=clp_hp_h_pc",
    };
    const { covers, log } = await lookUp([frame]);
    expect(covers.size).toBe(0);
    expect(log).toEqual([
      missed(
        "Concise Systematic Theology",
        "amazon-com-dp-B0C9N1DB9N-plpRedirect-mhFallback-ref-clp-hp-h-pc"
      ),
    ]);
  });

  describe("takes as the same book", () => {
    it.each([
      ["the same title and author", "Orthodoxy", "Orthodoxy"],
      ["one without its article", "The Everlasting Man", "Everlasting Man"],
      ["other accents and ligatures", "Summa Theologiae", "Summa theologiæ"],
      ["one with a subtitle", "Orthodoxy", "Orthodoxy: A Personal Philosophy"],
      ["one without ours", "Orthodoxy: The Romance of Faith", "Orthodoxy"],
    ])("a title: %s", async (_, title, theirs) => {
      const { covers } = await lookUp([{ ...abolition, title }], {
        search: found({ title: theirs, author_name: ["C. S. Lewis"] }),
      });
      expect(covers.size).toBe(1);
    });

    it.each([
      ["C.S. Lewis", "Clive Staples Lewis"],
      ["John Frame", "John M. Frame"],
      ["Iain Murray", "Iain Hamish Murray"],
      ["Thomas Aquinas", "Saint Thomas Aquinas"],
      ["Augustine", "Saint Augustine of Hippo"],
      ["Frame", "John M. Frame"],
      ["Robert Whitfield and C.S. Lewis", "C. S. Lewis"],
      ["R.C. Sproul, Jr.", "R. C. Sproul Jr."],
    ])("an author: %s and %s", async (author, theirs) => {
      const { covers } = await lookUp([{ ...abolition, author }], {
        search: found({ title: abolition.title, author_name: [theirs] }),
      });
      expect(covers.size).toBe(1);
    });
  });

  describe("rejects", () => {
    it.each([
      ["The Abolition of Man & the Great Divorce", undefined],
      ["Abolition", undefined],
      ["The Abolition of Man Index", undefined],
      ["The Abolition of Man", "A Study Guide"],
      ["The Abolition of Man: Workbook", undefined],
    ])("the title %s (%s)", async (title, subtitle) => {
      const { covers, log } = await lookUp([abolition], {
        search: found({ title, subtitle, author_name: ["C. S. Lewis"] }),
      });
      expect(covers.size).toBe(0);
      expect(log).toEqual([missed(abolition.title, NAME)]);
    });

    it("a different subtitle", async () => {
      const { covers } = await lookUp(
        [{ ...abolition, title: "Orthodoxy: The Romance of Faith" }],
        {
          search: found({
            title: "Orthodoxy",
            subtitle: "A History",
            author_name: ["C. S. Lewis"],
          }),
        }
      );
      expect(covers.size).toBe(0);
    });

    it.each([
      ["C.S. Lewis", "C. S. Forester"],
      ["C.S. Lewis", "George Lewis"],
      ["John M. Frame", "John P. Frame"],
      ["R.C. Sproul", "R. C. Sproul Jr."],
      ["Augustine", "Augustine Birrell"],
    ])("an author: %s and %s", async (author, theirs) => {
      const { covers } = await lookUp([{ ...abolition, author }], {
        search: found({ title: abolition.title, author_name: [theirs] }),
      });
      expect(covers.size).toBe(0);
    });

    it("a book with no author given", async () => {
      const { covers } = await lookUp([abolition], {
        search: found({ title: abolition.title }),
      });
      expect(covers.size).toBe(0);
    });
  });

  it("prefers the cover of the title alone over one with a subtitle", async () => {
    const { asked } = await lookUp([abolition], {
      search: madeUpResponse({
        docs: [
          {
            title: abolition.title,
            subtitle: "Large Print",
            author_name: ["C. S. Lewis"],
            cover_i: 1,
          },
          {
            title: abolition.title,
            author_name: ["C. S. Lewis"],
            cover_i: 2,
          },
        ],
      }),
    });
    expect(asked[1]).toContain("/b/id/2-L.jpg");
  });

  it("goes on to the next cover when one is missing or isn't an image", async () => {
    const { covers, asked } = await lookUp([abolition], {
      search: madeUpResponse({
        docs: [1, 2, 3].map((cover_i) => ({
          title: abolition.title,
          author_name: ["C. S. Lewis"],
          cover_i,
        })),
      }),
      cover: (url) =>
        url.includes("/1-L")
          ? NO_COVER
          : url.includes("/2-L")
            ? madeUpResponse("not an image")
            : image,
    });
    expect(covers.size).toBe(1);
    expect(asked).toHaveLength(4);
  });

  it("never asks for a book without an author, since none could be matched", async () => {
    const { asked, log } = await lookUp([
      { title: abolition.title, url: abolition.url },
    ]);
    expect(asked).toEqual([]);
    expect(log).toEqual([missed(abolition.title, NAME)]);
  });

  it("asks once for a link two Episodes give", async () => {
    const { asked, covers } = await lookUp([abolition, abolition], {
      search: ABOLITION,
    });
    expect(asked).toHaveLength(2);
    expect(covers.size).toBe(1);
  });

  it.each([
    [
      "answers with an error",
      {
        search: madeUpResponse("", { status: 503, statusText: "Unavailable" }),
      },
      "answered 503 Unavailable",
    ],
    [
      "can't be reached",
      {
        search: () => {
          throw new TypeError("fetch failed");
        },
      },
      "couldn't be reached: fetch failed",
    ],
    [
      "answers with something else",
      { search: madeUpResponse({ error: "?" }) },
      "Open Library's answer has no list of books",
    ],
    [
      "can't give a cover it lists",
      {
        search: ABOLITION,
        cover: () => madeUpResponse("", { status: 500, statusText: "Error" }),
      },
      "answered 500 Error",
    ],
  ])(
    "stops asking when Open Library %s, naming the books, without failing",
    async (_, answers, reason) => {
      const other = { ...abolition, title: "Miracles", url: "https://b.org/" };
      const { covers, log, asked } = await lookUp([abolition, other], answers);
      expect(covers.size).toBe(0);
      expect(asked.filter((url) => url.includes("search.json"))).toHaveLength(
        1
      );
      expect(log).toHaveLength(1);
      expect(log[0]).toMatch(
        /^Open Library couldn't be asked for covers, so these Book cards go without one: "The Abolition of Man", "Miracles": /
      );
      expect(log[0]).toContain(reason);
    }
  );

  describe("an override", () => {
    it("wins, and nothing is asked", async () => {
      const { covers, saved, asked, log } = await lookUp([abolition], {
        search: ABOLITION,
        overrides: { [`${NAME}.png`]: "ours", "README.md": "How to" },
      });
      expect(covers.get(abolition.url)).toMatchObject({
        fromOpenLibrary: false,
      });
      expect(saved).toEqual({ [NAME]: "ours" });
      expect(asked).toEqual([]);
      expect(log).toEqual([]);
    });

    it("fails the build when it isn't an image", async () => {
      await expect(
        lookUp([abolition], { overrides: { [`${NAME}.jpg`]: "not an image" } })
      ).rejects.toThrow(
        `src/content/book-covers/${NAME}.jpg isn't an image the build can use`
      );
    });

    it("is named in the log when no book has its link", async () => {
      const { log } = await lookUp([], { overrides: { "typo.jpg": "ours" } });
      expect(log).toEqual([
        "src/content/book-covers/typo.jpg is named for no Book card's link, so no page shows it",
      ]);
    });
  });

  it("cuts a long link's name, keeping it the link's own", async () => {
    const long = (end: string) => ({
      title: abolition.title,
      url: `https://example.com/${"a".repeat(300)}${end}`,
    });
    const { log } = await lookUp([long("1"), long("2")]);
    const names = log.map((line) => /named (\S+)\.jpg/.exec(line)?.[1] ?? "");
    expect(new Set(names).size).toBe(2);
    expect(names.every((name) => name.length <= 100)).toBe(true);
  });
});
