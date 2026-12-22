// What the Book cards' guard makes of samples on a real Episode, and the cover
// Open Library has for each book it keeps, to try a change to either on Feed
// notes nobody made up for its tests. Run by scripts/try-book-cards.ts.
import {
  booksAnswered,
  checkBooks,
  type BookAnswer,
  type BookSources,
  type SavedBook,
} from "./book-cards";

// Tries each line of `text`, a JSON list of books as the model answers them,
// and returns the exit code: 1 when a line can't be read or there is none.
// `findCover` says what a kept book's card would show for its cover.
export async function tryBookCards(
  text: string,
  sources: BookSources,
  findCover: (book: SavedBook) => Promise<string>,
  log: (line: string) => void
): Promise<number> {
  const samples: BookAnswer[][] = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (line.trim() === "") continue;
    const books = booksIn(line);
    if (books === null) {
      log(
        `Line ${i + 1} isn't books: write [{"title": "...", "author": "..." or null, "link": "https://..."}, ...]`
      );
      return 1;
    }
    samples.push(books);
  }
  if (samples.length === 0) {
    log("No books to try: put a list of them on each line");
    return 1;
  }
  for (const books of samples) {
    const { kept, dropped, unauthored } = checkBooks(books, sources);
    for (const book of kept) {
      const by = book.author === undefined ? "no author" : `by ${book.author}`;
      log(`keeps: ${book.title}, ${by}, ${book.url}`);
      log(`  cover: ${await findCover(book)}`);
    }
    for (const { title, author } of unauthored) {
      log(`leaves ${author} off ${title}, as neither source names them`);
    }
    for (const { title, link, reason } of dropped) {
      log(`leaves out, as ${reason}: ${title}, ${link}`);
    }
  }
  return 0;
}

function booksIn(line: string): BookAnswer[] | null {
  try {
    return booksAnswered(JSON.parse(line));
  } catch {
    return null;
  }
}
