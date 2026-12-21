// The ESV passage endpoint behind GET /api/passage. A visitor's tap asks for
// one Bible reference, and the answer is the ESV's text of it, its canonical
// reference and its page on esv.org. The ESV API and the edge cache are
// injected, so nothing here talks to Crossway or Cloudflare.
//
// The text only passes through: it is never sent to an AI system, nor stored
// in a page or the repo (ADR 0006). The edge keeps a passage, or a
// "not-found", for an hour.
//
// The passage panel (src/components/passage-panel.tsx) reads the answer with
// `passageIn`. The Episode writer's guard on Scripture Margin notes
// (src/lib/margin-notes.ts) holds each to the same reference rules,
// `parseReference` and `isWhatWasAsked` below, so every note it saves opens a
// passage here.

export type Passage = {
  // As the ESV API writes it: "Ephesians 2:8–9".
  reference: string;
  // Crossway's markup, ending in its own "(ESV)" notice.
  html: string;
  // The passage on esv.org.
  url: string;
};

// Why the endpoint gave no passage: the request isn't shaped like a Bible
// reference, the ESV has no such passage or its API won't give it whole, this
// Worker has no key (previews), or the ESV API couldn't answer.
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

// One book, its number first if it has one, then a chapter, a verse, or a range
// of either: "John 3", "1 John 4:7-5:2", "Song of Solomon 2:1". The chapter is
// required, so no request asks for a whole book by name. A book is one word,
// but for Song of Solomon, since the ESV API makes what it can of more: asked
// on 2026-12-15 for "Dan is quoting Ephesians 2:8", it gave Daniel 1.
const REFERENCE =
  /^(?:(?:[1-3]|first|second|third) )?(?:song of (?:solomon|songs)|[a-z]{1,20}\.?) (\d{1,3})(?::(\d{1,3}))?(?:-(\d{1,3})(?::(\d{1,3}))?)?$/i;

const DASHES = /[\u2010-\u2015\u2212]/g;

// A request's reference, with the numbers it names: "John 3:16-4:2" is from 3,
// fromVerse 16, to 4, toVerse 2. In "John 3:16-18", `to` is a verse.
export type Reference = {
  text: string;
  from: number;
  fromVerse?: number;
  to?: number;
  toVerse?: number;
};

// The endpoint's answer as the panel reads it: the passage, or null for any
// answer without one, which leaves the panel only its link to esv.org.
export function passageIn(answer: unknown): Passage | null {
  if (
    typeof answer === "object" &&
    answer !== null &&
    "ok" in answer &&
    answer.ok === true &&
    "reference" in answer &&
    typeof answer.reference === "string" &&
    "html" in answer &&
    typeof answer.html === "string" &&
    "url" in answer &&
    typeof answer.url === "string"
  ) {
    return { reference: answer.reference, html: answer.html, url: answer.url };
  }
  return null;
}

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
  const key = `${url.origin}${url.pathname}?${new URLSearchParams({ reference: reference.text.toLowerCase() })}`;
  const cached = await cache.match(key);
  if (cached) return cached;

  let found: FoundPassage | null;
  try {
    found = await lookUp(reference.text);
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

export function parseReference(given: string | null): Reference | null {
  const text = (given ?? "").trim().replace(/\s+/g, " ").replace(DASHES, "-");
  const match = REFERENCE.exec(text);
  if (match === null) return null;
  const number = (group: number) =>
    match[group] === undefined ? undefined : Number(match[group]);
  return {
    text,
    from: Number(match[1]),
    fromVerse: number(2),
    to: number(3),
    toVerse: number(4),
  };
}

/**
 * Whether the passage found begins and ends where the reference does. The ESV
 * API moves a chapter or verse that doesn't exist to the nearest one that does
 * (asked on 2026-12-15, "Ephesians 9:1" gave 6:1 and "John 3:99" gave 3:36),
 * and cuts a passage too long for it ("Psalm 1-36" ended at 36:1), each time as
 * a plain success.
 */
export function isWhatWasAsked(
  { from, fromVerse, to, toVerse }: Reference,
  { reference, first, last }: FoundPassage
): boolean {
  const is = (found: Verse, chapter?: number, verse?: number) =>
    found.chapter === chapter && (verse === undefined || found.verse === verse);

  if (fromVerse !== undefined) {
    // "3:16", "3:16-18" or "3:16-4:2".
    const [chapter, verse] =
      toVerse === undefined ? [from, to ?? fromVerse] : [to, toVerse];
    return is(first, from, fromVerse) && is(last, chapter, verse);
  }
  // "3", "3-4" or "3-4:2": chapters, or verses in a book of one chapter, as
  // "Jude 3" is. The ESV API names a last chapter's verse only when it stops
  // short of the end: "Psalms 1–35" is whole, "Psalms 1–36:1" was cut.
  const isCut = toVerse === undefined && reference.includes(":");
  return (
    (is(first, from, 1) && is(last, to ?? from, toVerse) && !isCut) ||
    (toVerse === undefined && is(first, 1, from) && is(last, 1, to ?? from))
  );
}

function respond(status: number, result: PassageResult): Response {
  return Response.json(result, { status });
}
