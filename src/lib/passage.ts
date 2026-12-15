// The ESV passage endpoint behind GET /api/passage. A visitor's tap asks for
// one Bible reference, and the answer is the ESV's text of it, its canonical
// reference and its page on esv.org. The ESV API and the edge cache are
// injected, so nothing here talks to Crossway or Cloudflare.
//
// The text only passes through: it is never sent to an AI system, nor stored
// in a page or the repo (ADR 0006). The edge keeps each answer an hour.

export type Passage = {
  // As the ESV API writes it: "Ephesians 2:8–9".
  reference: string;
  // Crossway's markup, ending in its own "(ESV)" notice.
  html: string;
  // The passage on esv.org.
  url: string;
};

// Why the endpoint gave no passage: the request isn't shaped like a Bible
// reference, the ESV has no such passage, this Worker has no key (previews),
// or the ESV API couldn't answer.
export type PassageError = "invalid" | "not-found" | "no-key" | "unavailable";

// What the page reads to show the passage or fall back to its link.
export type PassageResult =
  ({ ok: true } & Passage) | { ok: false; error: PassageError };

export type Verse = { chapter: number; verse: number };

// What the ESV API found: the passage, with the first and last verse it holds.
export type FoundPassage = Pick<Passage, "reference" | "html"> & {
  first: Verse;
  last: Verse;
};

// Null when the ESV API knows no such passage.
export type LookUpPassage = (reference: string) => Promise<FoundPassage | null>;

export type PassageDeps = {
  // Null without a key.
  lookUp: LookUpPassage | null;
  cache: {
    match(url: string): Promise<Response | undefined>;
    put(url: string, response: Response): Promise<void>;
  };
};

const CACHE_SECONDS = 60 * 60;

// A book, its number first if it has one, then a chapter, a verse, or a range
// of either: "John 3", "1 John 4:7-5:2", "Song of Solomon 2:1". The chapter is
// required, so no request asks for a whole book by name.
const REFERENCE =
  /^(?:[1-3] )?[a-z]+(?: [a-z]+){0,3} (\d{1,3})(?::(\d{1,3}))?(?:-(\d{1,3})(?::(\d{1,3}))?)?$/i;
const REFERENCE_MAX_LENGTH = 50;

const DASHES = /[‐-―−]/g;

export async function handlePassage(
  request: Request,
  { lookUp, cache }: PassageDeps
): Promise<Response> {
  const url = new URL(request.url);
  const reference = parseReference(url.searchParams.get("reference"));
  if (reference === null) return respond(400, { ok: false, error: "invalid" });
  if (lookUp === null) return respond(503, { ok: false, error: "no-key" });

  // One address per reference, however it was typed or what else the query
  // holds, so no extra parameter gets past the cache.
  const key = `${url.origin}${url.pathname}?${new URLSearchParams({ reference: reference.toLowerCase() })}`;
  const cached = await cache.match(key);
  if (cached) return cached;

  let found: FoundPassage | null;
  try {
    found = await lookUp(reference);
  } catch (error: unknown) {
    console.error("Passage: the ESV API couldn't answer", error);
    return respond(502, { ok: false, error: "unavailable" });
  }
  const answer =
    found !== null && isWhatWasAsked(reference, found)
      ? respond(200, {
          ok: true,
          reference: found.reference,
          html: found.html,
          url: esvUrl(found.reference),
        })
      : respond(404, { ok: false, error: "not-found" });
  answer.headers.set("Cache-Control", `public, max-age=${CACHE_SECONDS}`);
  await cache.put(key, answer.clone());
  return answer;
}

/** The passage's page on esv.org: "https://www.esv.org/Ephesians+2:8-9/". */
export function esvUrl(reference: string): string {
  const path = reference.replace(DASHES, "-").replace(/\s+/g, "+");
  return `https://www.esv.org/${path}/`;
}

function parseReference(text: string | null): string | null {
  const reference = (text ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(DASHES, "-");
  return reference.length <= REFERENCE_MAX_LENGTH && REFERENCE.test(reference)
    ? reference
    : null;
}

/**
 * Whether the passage found begins and ends where the reference does. The ESV
 * API moves a chapter or verse that doesn't exist to the nearest one that does
 * (asked on 2026-12-15, "Ephesians 9:1" gave 6:1 and "John 3:99" gave 3:36),
 * and cuts a passage too long for it ("Psalm 1-150" ended at 36:1), each time
 * as a plain success.
 */
function isWhatWasAsked(
  reference: string,
  { first, last }: FoundPassage
): boolean {
  const [from, fromVerse, to, toVerse] = (REFERENCE.exec(reference) ?? [])
    .slice(1)
    .map((digits) => (digits === undefined ? undefined : Number(digits)));
  const is = (found: Verse, chapter?: number, verse?: number) =>
    found.chapter === chapter && (verse === undefined || found.verse === verse);

  if (fromVerse !== undefined) {
    // "3:16", "3:16-18" or "3:16-4:2".
    const [chapter, verse] =
      toVerse === undefined ? [from, to ?? fromVerse] : [to, toVerse];
    return is(first, from, fromVerse) && is(last, chapter, verse);
  }
  // "3", "3-4" or "3-4:2": chapters, or verses in a book of one chapter, as
  // "Jude 3" is.
  return (
    (is(first, from, 1) && is(last, to ?? from, toVerse)) ||
    (toVerse === undefined && is(first, 1, from) && is(last, 1, to ?? from))
  );
}

function respond(status: number, result: PassageResult): Response {
  return Response.json(result, { status });
}
