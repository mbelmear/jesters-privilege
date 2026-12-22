// The covers of the Book cards, asked for once per build (`npm run
// snapshot`) and saved into the built site, so a page never loads one from
// another site. A Jester's own image always wins; otherwise Open Library is
// asked, and a cover counts only when its book's title and author closely
// match the card's. A book left without one gets the cover-less card, and
// never fails the build.
import { createHash } from "node:crypto";
import { authorNames, type SavedBook } from "./book-cards";
import { errorMessage } from "./download";
import { words } from "./margin-notes";

// Where a Jester's own covers are, each named for its book's link
// (`coverName`).
export const COVER_OVERRIDES = "src/content/book-covers";

export type Cover = CoverFile & {
  // Whether the page credits Open Library for it.
  fromOpenLibrary: boolean;
};
// Its address on the site, and its size in pixels.
export type CoverFile = { src: string; width: number; height: number };

// Each book's cover, by its link; a book with none is left out.
export type Covers = ReadonlyMap<string, Cover>;

// A book as the page shows it.
export type ShownBook = {
  title: string;
  author: string | null;
  url: string;
  // Null for none, which gets the cover-less card.
  cover: Cover | null;
};

export type CoverFiles = {
  // The names of the files in COVER_OVERRIDES.
  overrides(): Promise<string[]>;
  readOverride(file: string): Promise<Uint8Array>;
  // Writes the image where the built site serves it; null when it isn't one, or
  // is too small to be a cover.
  save(name: string, image: Uint8Array): Promise<CoverFile | null>;
};

// The part of fetch that Open Library's answers need: text and images.
export type CoverFetch = (url: string) => Promise<CoverResponse>;
type CoverResponse = Pick<
  Response,
  "ok" | "status" | "statusText" | "text" | "arrayBuffer"
>;

// The snapshot's copy of the covers (`Object.fromEntries`).
export function parseCovers(value: unknown): Covers {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Covers snapshot must map books' links to their covers");
  }
  const entries: [string, unknown][] = Object.entries(value);
  return new Map(
    entries.map(([link, cover]) => {
      if (
        typeof cover !== "object" ||
        cover === null ||
        !("src" in cover) ||
        typeof cover.src !== "string" ||
        !("width" in cover) ||
        typeof cover.width !== "number" ||
        !("height" in cover) ||
        typeof cover.height !== "number" ||
        !("fromOpenLibrary" in cover) ||
        typeof cover.fromOpenLibrary !== "boolean"
      ) {
        throw new Error(`Covers snapshot of ${link} isn't a cover`);
      }
      const { src, width, height, fromOpenLibrary } = cover;
      return [link, { src, width, height, fromOpenLibrary }];
    })
  );
}

const IMAGE_FILE = /\.(?:jpe?g|png|webp)$/i;

// How many of a book's matching covers to try before going without.
const COVERS_TRIED = 3;

export async function findCovers(
  books: readonly SavedBook[],
  {
    files,
    openLibrary,
    warn,
  }: {
    files: CoverFiles;
    openLibrary: CoverFetch;
    warn: (message: string) => void;
  }
): Promise<Covers> {
  const covers = new Map<string, Cover>();
  const overrides = new Map(
    (await files.overrides())
      .filter((file) => IMAGE_FILE.test(file))
      .map((file) => [file.replace(IMAGE_FILE, ""), file])
  );
  // A link two Episodes give is one book, by whichever gives its author.
  const byLink = new Map<string, SavedBook>();
  for (const book of books) {
    if (byLink.get(book.url)?.author === undefined) byLink.set(book.url, book);
  }
  const names = new Set<string>();
  const used = new Set<string>();
  // Once Open Library fails, the rest go unasked: waiting out a timeout for
  // each book could outlast the deploy.
  let failure: string | null = null;
  const unasked: string[] = [];
  for (const book of byLink.values()) {
    // Two links can give one name, so a later one's cover gets a file of its
    // own, while an image added for that name serves both.
    const plain = coverName(book.url);
    const own = `${plain}-${hashOf(book.url)}`;
    const name = names.has(plain) ? own : plain;
    names.add(name);
    const override = overrides.get(own) ?? overrides.get(plain);
    if (override !== undefined) {
      used.add(override);
      const saved = await files.save(name, await files.readOverride(override));
      if (saved === null) {
        throw new Error(
          `${COVER_OVERRIDES}/${override} isn't an image the build can use`
        );
      }
      covers.set(book.url, { ...saved, fromOpenLibrary: false });
      continue;
    }
    if (failure === null) {
      try {
        const saved = await fromOpenLibrary(book, name, files, openLibrary);
        if (saved !== null) {
          covers.set(book.url, { ...saved, fromOpenLibrary: true });
        } else {
          warn(
            `No cover found for "${book.title}", so its Book card goes without one. To give it one, add an image named ${name}.jpg (or .png or .webp) to ${COVER_OVERRIDES}/`
          );
        }
        continue;
      } catch (error: unknown) {
        failure = errorMessage(error);
      }
    }
    unasked.push(`"${book.title}"`);
  }
  if (failure !== null) {
    warn(
      `Open Library couldn't be asked for covers, so these Book cards go without one: ${unasked.join(", ")}: ${failure}`
    );
  }
  for (const file of overrides.values()) {
    if (used.has(file)) continue;
    warn(
      `${COVER_OVERRIDES}/${file} is named for no Book card's link, so no page shows it`
    );
  }
  return covers;
}

// The longest name a cover's file gets before its link is cut, its hash
// keeping it apart from others that start the same.
const NAME_LENGTH = 80;

// What a book's cover is called, override or not: its link without "https://"
// or "www.", everything but letters and digits a hyphen.
export function coverName(link: string): string {
  const name = link
    .replace(/^https?:\/\/(?:www\.)?/i, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (name.length <= NAME_LENGTH) return name;
  return `${name.slice(0, NAME_LENGTH)}-${hashOf(link)}`;
}

const hashOf = (link: string) =>
  createHash("sha256").update(link).digest("hex").slice(0, 8);

// The cover of the first match that has one, saved, or null for none. Throws
// when Open Library can't answer.
async function fromOpenLibrary(
  book: SavedBook,
  name: string,
  files: CoverFiles,
  fetch: CoverFetch
): Promise<CoverFile | null> {
  if (book.author === undefined) return null;
  const query = new URLSearchParams({
    title: mainAndRest(book.title).main,
    author: authorNames(book.author)[0] ?? book.author,
    fields: "title,subtitle,author_name,cover_i",
    limit: "20",
  });
  const search = `https://openlibrary.org/search.json?${query.toString()}`;
  const answer = await ask(search, fetch);
  if (!answer.ok) throw refused(search, answer);
  const matches = listedBooks(await answer.text())
    .filter((listed) => isSameBook(book, listed))
    // Steady, so Open Library's own order stands otherwise.
    .sort((a, b) => extraWords(a) - extraWords(b));
  for (const { cover } of matches.slice(0, COVERS_TRIED)) {
    // Without default=false, a missing cover is answered with a blank image.
    const image = `https://covers.openlibrary.org/b/id/${cover}-L.jpg?default=false`;
    const response = await ask(image, fetch);
    if (response.status === 404) continue;
    if (!response.ok) throw refused(image, response);
    const saved = await files.save(
      name,
      new Uint8Array(await response.arrayBuffer())
    );
    if (saved !== null) return saved;
  }
  return null;
}

async function ask(url: string, fetch: CoverFetch) {
  try {
    return await fetch(url);
  } catch (error: unknown) {
    throw new Error(`${url} couldn't be reached: ${errorMessage(error)}`);
  }
}

const refused = (url: string, { status, statusText }: CoverResponse) =>
  new Error(`${url} answered ${status} ${statusText}`);

// A book in Open Library's search, with a cover.
type ListedBook = { title: string; authors: string[]; cover: number };

function listedBooks(text: string): ListedBook[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("Open Library's answer isn't JSON");
  }
  if (
    typeof value !== "object" ||
    value === null ||
    !("docs" in value) ||
    !Array.isArray(value.docs)
  ) {
    throw new Error("Open Library's answer has no list of books");
  }
  const docs: unknown[] = value.docs;
  return docs.flatMap((doc) => {
    if (typeof doc !== "object" || doc === null) return [];
    const held = new Map<string, unknown>(Object.entries(doc));
    const title = held.get("title");
    const subtitle = held.get("subtitle");
    const authors = held.get("author_name");
    const cover = held.get("cover_i");
    // One with no cover, or no author to match, is no use here.
    if (
      typeof title !== "string" ||
      typeof cover !== "number" ||
      !Array.isArray(authors)
    ) {
      return [];
    }
    return [
      {
        title: typeof subtitle === "string" ? `${title}: ${subtitle}` : title,
        authors: authors.filter((a): a is string => typeof a === "string"),
        cover,
      },
    ];
  });
}

const isSameBook = (book: SavedBook, listed: ListedBook) =>
  isSameTitle(book.title, listed.title) &&
  authorNames(book.author ?? "").some((ours) =>
    listed.authors.some((theirs) => isSameAuthor(ours, theirs))
  );

// A title up to its subtitle, and the rest: Open Library may put a subtitle
// or a series in the title itself, after a colon, semicolon or bracket.
function mainAndRest(title: string): { main: string; rest: string } {
  const [main = "", rest = ""] =
    /^([^:;(]*)[:;(]?([\s\S]*)$/.exec(title)?.slice(1) ?? [];
  return { main: main.trim(), rest };
}

const extraWords = ({ title }: ListedBook) =>
  plainWords(mainAndRest(title).rest).length;

// Words of a book about the book, or of part of it.
const NOT_THE_BOOK =
  /^(?:guide|workbook|study|summary|companion|commentary|index|journal|selections|abridged|volume|vol|part|student|questions)$/;

// The same title, its article aside. Either may lack the other's subtitle,
// but two must agree, one at least starting the other.
function isSameTitle(ours: string, theirs: string): boolean {
  const [a, b] = [mainAndRest(ours), mainAndRest(theirs)];
  const [mainA, mainB] = [a.main, b.main].map((main) =>
    plainWords(main)
      .join(" ")
      .replace(/^(?:the|an?) /, "")
  );
  if (mainA === "" || mainA !== mainB) return false;
  const [restA, restB] = [plainWords(a.rest), plainWords(b.rest)];
  if (restA.length > 0) {
    return restA.every((w, i) => restB[i] === undefined || restB[i] === w);
  }
  return !restB.some((word) => NOT_THE_BOOK.test(word));
}

const HONORIFICS = /^(?:saint|st|sir|dr|rev|reverend|pope)$/;
const SUFFIXES = /^(?:jr|sr|ii|iii)$/;

// The same surname, and given names that agree where both have them, an initial
// or a short form agreeing with the name it starts: "C.S. Lewis" is "Clive
// Staples Lewis", and "John Frame" "John M. Frame". Someone known by one name
// matches it alone or with a place: "Augustine" is "Augustine of Hippo".
function isSameAuthor(ours: string, theirs: string): boolean {
  const [a, b] = [nameParts(ours), nameParts(theirs)];
  if (a.suffix !== b.suffix || a.names.length === 0) return false;
  const [short, long] =
    a.names.length <= b.names.length ? [a.names, b.names] : [b.names, a.names];
  // A surname alone, of one word or more.
  if (short.every((name, i) => name === long[long.length - short.length + i])) {
    return true;
  }
  if (short.length === 1) return short[0] === long[0] && long[1] === "of";
  if (short.at(-1) !== long.at(-1)) return false;
  return short
    .slice(0, -1)
    .every((given, i) => i >= long.length - 1 || agrees(given, long[i]));
}

function nameParts(name: string): { names: string[]; suffix: string } {
  const names = plainWords(name).filter((word) => !HONORIFICS.test(word));
  const last = names.at(-1) ?? "";
  return SUFFIXES.test(last)
    ? { names: names.slice(0, -1), suffix: last }
    : { names, suffix: "" };
}

const agrees = (a: string, b: string | undefined) =>
  b !== undefined && (a.startsWith(b) || b.startsWith(a));

// A title's or name's words without accents: "Summa theologiæ" is "summa",
// "theologiae".
const plainWords = (text: string) =>
  words(
    text
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/æ/gi, "ae")
      .replace(/œ/gi, "oe")
      .replace(/&/g, " and ")
  );
