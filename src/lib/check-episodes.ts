// Whether each Episode's live page shows what's saved for it: its Transcript
// and AI-written pieces on the `transcripts` branch. For after a Transcribe run
// or a hand edit; #368's launch did it with throwaway scripts.
// scripts/check-episodes.ts wires in the network.
import { findAll, innerText } from "domutils";
import { parseDocument } from "htmlparser2";
import {
  BUILD_MANIFEST_PATH,
  buildRecord,
  compareRecords,
  parseBuildManifest,
  type BuildRecord,
} from "./build-manifest";
import { errorMessage, type Fetch } from "./download";
import type { FeedSnapshot } from "./episode-feed";
import { episodePath } from "./episode-path";
import type { EpisodePieces } from "./episode-pieces";
import { PIECE_WORDS, WRITING_PIECES } from "./episode-writer";
import { parseFeed } from "./feed";
import { noteName, type MarginNote } from "./margin-notes";
import { personNamed, type Person } from "./people";
import { parseCues, type TranscriptText } from "./transcript";

export type CheckEpisodesEnv = {
  // Everything a fresh build would read.
  lookUp: () => Promise<FeedSnapshot>;
  fetch: Fetch;
  // Whoever has a Person card (src/content/people.ts): a note naming one shows
  // their full name.
  people: readonly Person[];
  // The live site, such as https://jestersprivilegepodcast.com.
  siteUrl: string;
  log: (line: string) => void;
};

// Letters and digits alone: the page's markup splits and spaces words in ways
// the saved text doesn't.
const bare = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, "");
const bareHtml = (html: string) =>
  bare(innerText(parseDocument(html).children));

type Page = {
  // All it shows, less its scripts, which repeat the text for React.
  text: string;
  // What's said, from the Transcript's paragraphs alone.
  said: string;
  // Each entry of the Chapters' list, and each heading in the Transcript: a
  // title can be words someone says.
  chapterList: string[];
  headings: string[];
  // Each Margin note's in the Transcript: the name alone is in what's said too,
  // and the Show notes repeat some.
  notes: string[];
  // Each Book card's link and title. The Show notes can hold both, in a list
  // too, but no `<div>`, as a card's list item does.
  cards: { url: string | undefined; title: string }[];
};

function readPage(html: string): Page {
  const { children } = parseDocument(html);
  const named = (name: string, within = children) =>
    findAll((el) => el.name === name, within);
  const texts = (elements: typeof children) =>
    elements.map((el) => bare(innerText(el)));
  const paragraphs = findAll((el) => "data-paragraph" in el.attribs, children);
  return {
    text: bare(innerText(children)),
    said: texts(paragraphs.flatMap((el) => named("p", el.children))).join(""),
    chapterList: texts(named("ol").flatMap((el) => named("li", el.children))),
    headings: texts(named("h3")),
    notes: texts(
      paragraphs.flatMap((el) =>
        findAll((note) => "data-note" in note.attribs, el.children)
      )
    ),
    cards: named("li")
      .flatMap((item) => named("div", item.children))
      .flatMap((details) => named("a", details.children))
      .map((link) => ({
        url: link.attribs.href,
        title: bare(innerText(link)),
      })),
  };
}

// The parts of a written piece, each as its page should show it.
type Part = { what: string; shown: (page: Page) => boolean };

const inText = (what: string, words = bare(what)): Part => ({
  what,
  shown: ({ text }) => text.includes(words),
});

function partsOf(
  name: (typeof WRITING_PIECES)[number],
  pieces: EpisodePieces,
  // A note's reference or name, as the page shows it.
  shownName: (note: MarginNote) => string
): Part[] {
  switch (name) {
    case "recap":
      return pieces.recap?.status === "written"
        ? [inText(pieces.recap.text)]
        : [];
    case "showNotes":
      // Between its Margin notes, which the page writes out its own way.
      return pieces.showNotes?.status === "written"
        ? pieces.showNotes.text
            .split(/<span data-note[^>]*>.*?<\/span>/)
            .map((html) => inText(html, bareHtml(html)))
        : [];
    case "chapters": {
      if (pieces.chapters?.status !== "written") return [];
      const { chapters } = pieces.chapters;
      // The page doesn't list a single one.
      const listed = chapters.length > 1;
      return chapters.map(({ title }) => ({
        what: title,
        shown: ({ chapterList, headings }) =>
          (!listed ||
            chapterList.some((entry) => entry.endsWith(bare(title)))) &&
          headings.includes(bare(title)),
      }));
    }
    case "marginNotes":
      return pieces.marginNotes?.status === "written"
        ? pieces.marginNotes.notes.map((note) => ({
            what: noteName(note),
            // At its end, so "Genesis 3" isn't found in "Genesis 31".
            shown: ({ notes }) =>
              notes.some((shown) => shown.endsWith(bare(shownName(note)))),
          }))
        : [];
    case "bookCards":
      return pieces.bookCards?.status === "written"
        ? pieces.bookCards.books.map(({ title, url }) => ({
            what: title,
            shown: ({ cards }) =>
              cards.some(
                (card) => card.url === url && card.title === bare(title)
              ),
          }))
        : [];
    default: {
      const unhandled: never = name;
      return unhandled;
    }
  }
}

// Each cue right after the last one found: "Yeah" is said in many places. A
// word the page changes loses every cue after it too, so read the first.
function transcriptParts(transcript: TranscriptText | undefined): Part[] {
  if (!transcript) return [];
  let from = 0;
  return parseCues(transcript.vtt).map(({ text }) => ({
    what: text,
    shown: ({ said }) => {
      const found = said.startsWith(bare(text), from);
      if (found) from += bare(text).length;
      return found;
    },
  }));
}

// The Episodes whose Transcript or pieces the live site was built with and this
// run finds none of. A feed check lets that pass: the page still has them.
function gone(live: BuildRecord, fresh: BuildRecord): string[] {
  const missing = (before: string[], now: string[]) =>
    before.filter((guid) => !now.includes(guid));
  return [
    ...new Set([
      ...missing(live.transcripts, fresh.transcripts),
      ...missing(Object.keys(live.pieces), Object.keys(fresh.pieces)),
      ...missing(
        Object.keys(live.cleanedTranscripts),
        Object.keys(fresh.cleanedTranscripts)
      ),
    ]),
  ];
}

// How a piece stands on the page: "8 shown", or which parts are missing.
function standing(parts: readonly Part[], page: Page) {
  const missing = parts.filter((part) => !part.shown(page));
  const first = missing[0];
  return first === undefined
    ? { ok: true, words: `${parts.length} shown` }
    : {
        ok: false,
        words: `${missing.length} of ${parts.length} MISSING, first "${first.what.slice(0, 80)}"`,
      };
}

/**
 * Logs what each Episode's page shows of what's saved, and returns the exit
 * code: 1 when the live site was built from something older, or from a file
 * that's gone or a host's Transcript that can't be had now, or a page lacks any
 * of it. A piece that failed, or
 * isn't written yet, is only named: its page has its fallback.
 */
export async function checkEpisodes({
  lookUp,
  fetch,
  people,
  siteUrl,
  log,
}: CheckEpisodesEnv): Promise<number> {
  const read = async (path: string): Promise<string> => {
    const address = `${siteUrl}${path}`;
    const response = await fetch(address);
    if (!response.ok) throw new Error(`${address} answered ${response.status}`);
    return response.text();
  };
  const [snapshot, manifest] = await Promise.all([
    lookUp(),
    read(BUILD_MANIFEST_PATH),
  ]);
  const built: unknown = JSON.parse(manifest);
  const live = parseBuildManifest(built);
  const fresh = buildRecord(snapshot);
  const { rebuild, reason } = compareRecords(live, fresh);
  log(reason);
  const lost = gone(live, fresh);
  if (lost.length > 0) {
    log(
      `The live site has a Transcript or AI-written pieces that have left the branch or the feed, or a host's Transcript that couldn't be had just now: ${lost.join(", ")}`
    );
  }
  let ok = !rebuild && lost.length === 0;

  const episodes = parseFeed(snapshot.feed);
  const reports = await Promise.all(
    episodes.map(async (episode) => {
      const path = episodePath(episode);
      const heading = `${path} "${episode.title}"`;
      let page: Page;
      try {
        page = readPage(await read(path));
      } catch (error: unknown) {
        return { ok: false, lines: [`${heading}: ${errorMessage(error)}`] };
      }
      const pieces = snapshot.pieces.get(episode.guid) ?? {};
      const transcript = snapshot.transcripts.get(episode.guid);
      const cues = standing(transcriptParts(transcript), page);
      const kind = transcript?.cleaned ? "cleaned" : "uncleaned";
      const shownName = (note: MarginNote) =>
        (note.kind === "person" &&
          personNamed(people, note.name, episode.guid).person?.name) ||
        noteName(note);
      const rows = WRITING_PIECES.map((name) => {
        const piece = pieces[name];
        const label = PIECE_WORDS[name].name;
        if (piece?.status !== "written") {
          const why = piece
            ? `failed, try ${piece.tries}: ${piece.reason}`
            : "not written";
          return { ok: true, line: `${label}: ${why}` };
        }
        const { ok, words } = standing(partsOf(name, pieces, shownName), page);
        return { ok, line: `${label}: ${words}` };
      });
      return {
        ok: cues.ok && rows.every((row) => row.ok),
        lines: [
          heading,
          transcript
            ? `  Transcript (${kind}), by cue: ${cues.words}`
            : "  Transcript: none yet",
          ...rows.map(({ line }) => `  ${line}`),
        ],
      };
    })
  );
  for (const report of reports) {
    report.lines.forEach(log);
    ok &&= report.ok;
  }
  return ok ? 0 : 1;
}
