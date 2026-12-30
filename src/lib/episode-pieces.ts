import { americanSpellings, type AmericanSpelling } from "./british-spelling";
import { booksSaved, type SavedBook } from "./book-cards";
import { chaptersSaved, type Chapter } from "./chapters";
import { feedNotesText, type Episode } from "./feed";
import { joined } from "./joined";
import { marginNotesSaved, type MarginNote } from "./margin-notes";
import { oneLine } from "./one-line";
import { readSavedFile, type SavedFile } from "./saved-file";

// The pieces of an Episode's page that AI writes, as the Episode writer
// (src/lib/episode-writer.ts) saves them: one JSON file per Episode on the
// `transcripts` branch, beside its Transcript. Builds read them into the feed
// snapshot (src/lib/episode-feed.ts). The file is laid out to be edited by
// hand: the writer rewrites only a failed piece in it. Once it's deleted, the
// next run writes it again if it takes the Episode: in its first week, or on a
// run started by hand.

// A piece that failed (an error, a refusal or its guard) is kept as failed,
// with why, and the page uses that piece's fallback.
export type Piece = { status: "written"; text: string } | FailedPiece;
export type ChaptersPiece =
  { status: "written"; chapters: Chapter[] } | FailedPiece;
export type MarginNotesPiece =
  { status: "written"; notes: MarginNote[] } | FailedPiece;
export type BookCardsPiece =
  { status: "written"; books: SavedBook[] } | FailedPiece;
// `tries` counts the runs that failed it, which the writer stops at
// (MAX_TRIES, src/lib/episode-writer.ts).
export type FailedPiece = { status: "failed"; reason: string; tries: number };

// A piece left out hasn't been written yet. A cleaned Transcript that passed is
// a file of its own (`cleanedFileName`, src/lib/transcript.ts), so only a
// failed one is kept here.
export type EpisodePieces = {
  transcript?: FailedPiece;
  recap?: Piece;
  // Its text is HTML.
  showNotes?: Piece;
  chapters?: ChaptersPiece;
  // Written with no notes when the Episode has none to keep.
  marginNotes?: MarginNotesPiece;
  // Written with no books when the Feed notes link none.
  bookCards?: BookCardsPiece;
};

// Every key a pieces file may hold. The type refuses a piece left out.
const PIECE_KEYS: Record<keyof EpisodePieces, true> = {
  transcript: true,
  recap: true,
  showNotes: true,
  chapters: true,
  marginNotes: true,
  bookCards: true,
};

// The file an Episode's pieces are saved as, named as its Transcript's is
// (`transcriptFileName`).
export function piecesFileName(guid: string): string {
  return `${encodeURIComponent(guid)}.json`;
}

export function serializePieces(pieces: EpisodePieces): string {
  return `${JSON.stringify(pieces, null, 2)}\n`;
}

// Each Episode's saved pieces, by feed GUID; an Episode with none is left out.
export type SavedPieces = ReadonlyMap<string, EpisodePieces>;

// The pieces whose absence the build log names. A failed Transcript is named by
// the Episode feed, which knows whether a hand-made one took its place.
const SHOWN_PIECES = [
  "recap",
  "showNotes",
  "chapters",
  "marginNotes",
  "bookCards",
] as const;
type ShownPiece = (typeof SHOWN_PIECES)[number];

const PIECES: { [P in ShownPiece]: { failed: string; missing: string } } = {
  recap: {
    failed: "Recap, which failed",
    missing: "No Recap saved yet, so these open with their Feed notes",
  },
  showNotes: {
    failed: "Show notes, which failed",
    missing: "No Show notes saved yet, so these show their Feed notes",
  },
  chapters: {
    failed: "Chapters, which failed",
    missing: "No Chapters saved yet, so these have none",
  },
  marginNotes: {
    failed: "Margin notes, which failed",
    missing: "No Margin notes saved yet, so these have none",
  },
  bookCards: {
    failed: "Book cards, which failed",
    missing: "No Book cards saved yet, so these have none",
  },
};

// Reads every Episode's saved pieces. One that's missing or failed never fails
// the build, since each piece has a fallback; the log names the Episode and
// why. Those with nothing saved share one line, since that's every Episode
// while the writer is off. A file that can't be read, or is invalid, throws.
export async function loadPieces(
  episodes: readonly Pick<Episode, "guid" | "title">[],
  io: {
    saved: SavedFile;
    warn: (message: string) => void;
  }
): Promise<SavedPieces> {
  const found = new Map<string, EpisodePieces>();
  const missing: { [P in ShownPiece]: string[] } = {
    recap: [],
    showNotes: [],
    chapters: [],
    marginNotes: [],
    bookCards: [],
  };
  const files = await Promise.all(
    episodes.map(async ({ guid, title }) => {
      const fileName = piecesFileName(guid);
      const pieces = await readSavedFile(
        { title },
        fileName,
        io.saved,
        (text) => parsePieces(fileName, text)
      );
      return { guid, title, pieces };
    })
  );
  for (const { guid, title, pieces } of files) {
    if (pieces !== null) found.set(guid, pieces);
    for (const name of SHOWN_PIECES) {
      const piece = pieces?.[name];
      if (piece === undefined) {
        missing[name].push(`"${title}"`);
      } else if (piece.status === "failed") {
        io.warn(
          `Episode "${title}" left without its ${PIECES[name].failed}: ${piece.reason}`
        );
      }
    }
  }
  for (const name of SHOWN_PIECES) {
    if (missing[name].length > 0) {
      io.warn(`${PIECES[name].missing}: ${missing[name].join(", ")}`);
    }
  }
  return found;
}

// Each Margin note in saved Show notes.
export const NOTES_IN_TEXT = /<span data-note[^>]*>.*?<\/span>/g;

// The American spellings in the words AI wrote: the Recap, the Show notes but
// for the names in their Margin notes, and the Chapters' titles. A person may
// mend one; no code does, and none fails a piece (#423).
export function americanSpellingsIn({
  recap,
  showNotes,
  chapters,
}: EpisodePieces): AmericanSpelling[] {
  return [
    recap?.status === "written" ? recap.text : "",
    showNotes?.status === "written"
      ? feedNotesText(showNotes.text.replace(NOTES_IN_TEXT, ""))
      : "",
    ...(chapters?.status === "written"
      ? chapters.chapters.map(({ title }) => title)
      : []),
  ].flatMap(americanSpellings);
}

export function parsePieces(fileName: string, text: string): EpisodePieces {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(`${fileName} isn't JSON`);
  }
  return toPieces(fileName, value);
}

// The snapshot's copy of them (`Object.fromEntries`).
export function parseSavedPieces(value: unknown): SavedPieces {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Pieces snapshot must map Episode GUIDs to their pieces");
  }
  const entries: [string, unknown][] = Object.entries(value);
  return new Map(
    entries.map(([guid, pieces]) => [
      guid,
      toPieces(`Pieces snapshot of ${guid}`, pieces),
    ])
  );
}

function toPieces(named: string, value: unknown): EpisodePieces {
  const isObject =
    typeof value === "object" && value !== null && !Array.isArray(value);
  const held = isObject ? value : {};
  refuseUnknownKeys(named, held);
  const recap = "recap" in held ? toPiece(held.recap) : undefined;
  const transcript =
    "transcript" in held ? toPiece(held.transcript) : undefined;
  const showNotes = "showNotes" in held ? toPiece(held.showNotes) : undefined;
  const chapters =
    "chapters" in held ? toChaptersPiece(held.chapters) : undefined;
  const marginNotes =
    "marginNotes" in held ? toMarginNotesPiece(held.marginNotes) : undefined;
  const bookCards =
    "bookCards" in held ? toBookCardsPiece(held.bookCards) : undefined;
  // `{}` is a file emptied by hand, to have its pieces written again. Anything
  // else without a piece is a slip, which mustn't be written over.
  const emptied = isObject && Object.keys(held).length === 0;
  if (
    recap === null ||
    showNotes === null ||
    chapters === null ||
    marginNotes === null ||
    bookCards === null ||
    (recap === undefined &&
      showNotes === undefined &&
      chapters === undefined &&
      marginNotes === undefined &&
      bookCards === undefined &&
      transcript === undefined &&
      !emptied)
  ) {
    throw new Error(
      `${named} must hold a "recap" or "showNotes", each {"status": "written", "text": "..."}, "chapters", {"status": "written", "chapters": [{"startSeconds": 83.46, "title": "..."}]}, "marginNotes", {"status": "written", "notes": [{"kind": "scripture", "startSeconds": 83.46, "reference": "Ephesians 2:8-9"}]}, or "bookCards", {"status": "written", "books": [{"title": "...", "author": "...", "url": "https://..."}]}, or any of them "failed" with a "reason"`
    );
  }
  if (transcript === null || transcript?.status === "written") {
    throw new Error(
      `${named} may hold only a failed "transcript", with a "reason": a cleaned one is a file of its own`
    );
  }
  return {
    ...(transcript && { transcript }),
    ...(recap && { recap }),
    ...(showNotes && { showNotes }),
    ...(chapters && { chapters }),
    ...(marginNotes && { marginNotes }),
    ...(bookCards && { bookCards }),
  };
}

// A misspelt key would read as a piece not written yet: a build would publish
// without it, and the Episode writer would pay for it again and save over it
// (#417).
function refuseUnknownKeys(named: string, held: object) {
  const unknown = Object.keys(held).filter(
    (key) => !Object.hasOwn(PIECE_KEYS, key)
  );
  if (unknown.length === 0) return;
  const names = unknown.length === 1 ? "names" : "name";
  throw new Error(
    `${named} holds ${quoted(unknown)}, which ${names} no piece: the pieces are ${quoted(Object.keys(PIECE_KEYS))}`
  );
}

// Escaped as JSON, so a line break in a key can't split a log line.
function quoted(keys: string[]): string {
  return joined(
    keys.map((key) => JSON.stringify(key)),
    "and"
  );
}

// The text goes on one line, since a hand edit may wrap it.
function toPiece(value: unknown): Piece | null {
  if (typeof value !== "object" || value === null || !("status" in value)) {
    return null;
  }
  if (
    value.status === "written" &&
    "text" in value &&
    typeof value.text === "string" &&
    value.text.trim() !== ""
  ) {
    return { status: "written", text: oneLine(value.text) };
  }
  return toFailedPiece(value);
}

function toChaptersPiece(value: unknown): ChaptersPiece | null {
  if (typeof value !== "object" || value === null || !("status" in value)) {
    return null;
  }
  if (value.status === "written" && "chapters" in value) {
    const chapters = chaptersSaved(value.chapters);
    return chapters && { status: "written", chapters };
  }
  return toFailedPiece(value);
}

function toMarginNotesPiece(value: unknown): MarginNotesPiece | null {
  if (typeof value !== "object" || value === null || !("status" in value)) {
    return null;
  }
  if (value.status === "written" && "notes" in value) {
    const notes = marginNotesSaved(value.notes);
    return notes && { status: "written", notes };
  }
  return toFailedPiece(value);
}

function toBookCardsPiece(value: unknown): BookCardsPiece | null {
  if (typeof value !== "object" || value === null || !("status" in value)) {
    return null;
  }
  if (value.status === "written" && "books" in value) {
    const books = booksSaved(value.books);
    return books && { status: "written", books };
  }
  return toFailedPiece(value);
}

// A failure with no count, as a hand edit may leave it, has had one try.
function toFailedPiece(value: object): FailedPiece | null {
  const tries = "tries" in value ? value.tries : 1;
  return "status" in value &&
    value.status === "failed" &&
    "reason" in value &&
    typeof value.reason === "string" &&
    typeof tries === "number" &&
    Number.isInteger(tries) &&
    tries >= 1
    ? { status: "failed", reason: value.reason, tries }
    : null;
}
