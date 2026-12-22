// The Book cards (GLOSSARY.md): the books an Episode's Feed notes link, each
// shown with its cover, title, author and the Jesters' own link. AI reads the
// books out of the Feed notes, and they publish with no one reading them
// first (ADR 0006), so the guard here holds each to the Feed notes' links and
// words. Covers are looked up apart, at build (src/lib/book-covers.ts).
import { holds, isWebAddress, words } from "./margin-notes";
import type { KeptLink } from "./show-notes";

// A book as it's saved.
export type SavedBook = {
  title: string;
  // As the Feed notes or the Transcript write it, several joined by "and";
  // left out when neither names one.
  author?: string;
  // The Jesters' link, exactly as the Feed notes give it.
  url: string;
};

// A book as the model answers it.
export type BookAnswer = { title: string; author: string | null; link: string };

// What the guard made of the model's books.
export type CheckedBooks = {
  kept: SavedBook[];
  dropped: (BookAnswer & { reason: string })[];
  // Kept, but without an author neither source names.
  unauthored: { title: string; author: string }[];
};

export type BookSources = {
  // The Feed notes as text (`feedNotesText`, src/lib/feed.ts).
  feedNotes: string;
  // The links they keep (`keptLinks`, src/lib/show-notes.ts).
  links: readonly KeptLink[];
  transcript: string;
  // Names no card may hold, though an Episode may say them.
  neverNamed: readonly string[];
};

// The books the model gave, or null when `value` isn't a list of them.
export function booksAnswered(value: unknown): BookAnswer[] | null {
  if (!Array.isArray(value)) return null;
  const books: BookAnswer[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const held = new Map<string, unknown>(Object.entries(item));
    const title = held.get("title");
    const author = held.get("author");
    const link = held.get("link");
    if (
      typeof title !== "string" ||
      (typeof author !== "string" && author !== null) ||
      typeof link !== "string"
    ) {
      return null;
    }
    books.push({
      title: title.trim(),
      author: author?.trim() || null,
      link: link.trim(),
    });
  }
  return books;
}

// The books as they're saved, or null when `value` isn't a list of them.
export function booksSaved(value: unknown): SavedBook[] | null {
  if (!Array.isArray(value)) return null;
  const books: SavedBook[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const held = new Map<string, unknown>(Object.entries(item));
    const title = held.get("title");
    const author = held.get("author");
    const url = held.get("url");
    if (
      typeof title !== "string" ||
      title.trim() === "" ||
      (author !== undefined && typeof author !== "string") ||
      typeof url !== "string"
    ) {
      return null;
    }
    books.push({
      title: title.trim(),
      ...(author?.trim() && { author: author.trim() }),
      url: url.trim(),
    });
  }
  return books;
}

// Each book checked against its sources: one is kept only when its link is
// one the Feed notes keep, they give its title word for word, not as the
// words of some other link, and no other card has its link. One whose author
// neither the Feed notes nor the Transcript names is kept without them.
export function checkBooks(
  answers: readonly BookAnswer[],
  sources: BookSources
): CheckedBooks {
  const checked: CheckedBooks = { kept: [], dropped: [], unauthored: [] };
  for (const answer of answers) {
    const reason = bookFault(answer, checked.kept, sources);
    if (reason !== null) {
      checked.dropped.push({ ...answer, reason });
      continue;
    }
    const { title, author, link: url } = answer;
    if (author === null) {
      checked.kept.push({ title, url });
    } else if (isNamed(author, sources)) {
      checked.kept.push({ title, author, url });
    } else {
      checked.kept.push({ title, url });
      checked.unauthored.push({ title, author });
    }
  }
  return checked;
}

function bookFault(
  { title, author, link }: BookAnswer,
  kept: readonly SavedBook[],
  { feedNotes, links, neverNamed }: BookSources
): string | null {
  const named = words(title);
  const own = links.find(({ address }) => address === link);
  if (own === undefined) return `the Feed notes don't hold its link, ${link}`;
  if (!holds(words(feedNotes), named)) return "the Feed notes don't name it";
  const banned = neverNamed.find((never) =>
    [title, author ?? ""].some((text) => holds(words(text), words(never)))
  );
  if (banned !== undefined) return `it names "${banned}"`;
  const elsewhere = links.find(
    (other) => other.address !== link && holds(words(other.words), named)
  );
  if (elsewhere !== undefined && !holds(words(own.words), named)) {
    return `the Feed notes link it at ${elsewhere.address}`;
  }
  return kept.some(({ url }) => url === link)
    ? "another card has its link"
    : null;
}

// The saved books the page can show, and why each other can't be: a hand edit
// can give one a link that isn't a web address, or that another has.
export function fittingBooks(saved: readonly SavedBook[]): {
  books: SavedBook[];
  problems: string[];
} {
  const books: SavedBook[] = [];
  const problems: string[] = [];
  for (const book of saved) {
    const problem = !isWebAddress(book.url)
      ? `its link, ${book.url}, isn't a web address`
      : books.some(({ url }) => url === book.url)
        ? "another card has its link"
        : null;
    if (problem === null) books.push(book);
    else problems.push(`Book card for "${book.title}": ${problem}`);
  }
  return { books, problems };
}

const isNamed = (author: string, { feedNotes, transcript }: BookSources) =>
  authorNames(author).every((name) =>
    [feedNotes, transcript].some((source) => holds(words(source), words(name)))
  );

// Each author in "C.S. Lewis and Martin Luther". A comma before "Jr." is part
// of a name.
export const authorNames = (author: string): string[] =>
  author
    .split(/\s+and\s+|\s*[&;]\s*|,(?!\s*(?:jr|sr|i{2,3})\b)/i)
    .map((name) => name.trim())
    .filter((name) => name !== "");
