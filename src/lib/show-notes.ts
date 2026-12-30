// The Show notes (GLOSSARY.md): AI writes them from the Feed notes and the
// Transcript, and until it has, or when they fail, the Feed notes stand in for
// them. Either way they leave out the links the site already shows
// (src/content/dropped-links.ts).
import {
  appendChild,
  getAttributeValue,
  getElementsByTagName,
  getInnerHTML,
  prepend,
  removeElement,
  textContent,
} from "domutils";
import {
  Element,
  isTag,
  isText,
  Text,
  type ChildNode,
  type Document,
} from "domhandler";
import { parseDocument } from "htmlparser2";
import {
  feedNotesText,
  sanitizeNotes,
  sanitizeShowNotes,
  type Episode,
} from "./feed";
import {
  isNamedKind,
  noteKey,
  noteName,
  type MarginNote,
  type ShownNote,
} from "./margin-notes";
import { oneLine } from "./one-line";

// What the length of an Episode's Show notes depends on.
export type SizedEpisode = Pick<Episode, "type" | "durationSeconds">;

const SHORT_SECONDS = 15 * 60;

// The most paragraphs an Episode's Show notes may have: one for a Bonus Episode
// or trailer under 15 minutes, and three for any other (Michael, #361, #423).
export const mostParagraphs = ({ type, durationSeconds }: SizedEpisode) =>
  type !== "full" && durationSeconds < SHORT_SECONDS ? 1 : 3;

export type ShowNotes = {
  // Sanitized, each Margin note in them an empty
  // `<span data-shown-note="0">`, numbered by its place in `notes`.
  html: string;
  // Whether AI wrote them, rather than their being the Feed notes.
  byAi: boolean;
  notes: ShownNote[];
};

// Whether the Show notes leave this link out.
export function isDropped(
  address: string,
  droppedLinks: readonly RegExp[]
): boolean {
  if (!URL.canParse(address)) return false;
  const { protocol, host, pathname } = new URL(address);
  if (protocol !== "https:" && protocol !== "http:") return false;
  const place = `${host.replace(/^www\./, "")}${pathname.replace(/\/+$/, "")}`;
  return droppedLinks.some((link) => link.test(place));
}

// The sanitized Feed notes without the dropped links. One with a line to
// itself goes words and all ("Follow us on Instagram."); one in a sentence
// leaves its words behind, so the sentence still reads.
export function withoutDroppedLinks(
  feedNotesHtml: string,
  droppedLinks: readonly RegExp[]
): string {
  const document = parseDocument(feedNotesHtml);
  const lines = linesOf(document.children, (link) =>
    isDropped(getAttributeValue(link, "href") ?? "", droppedLinks)
  );
  const dropped = new Set(lines.flatMap(({ links }) => [...links]));
  if (dropped.size === 0) return feedNotesHtml;
  for (const { links, words, end } of lines) {
    const rest = words.filter(({ link }) => link === null);
    const stays = rest.some(({ node }) => hasWords(node) || isInLink(node));
    if (links.size === 0 || stays) continue;
    for (const { node } of words) removeWithEmptied(node);
    if (end) removeElement(end);
  }
  for (const link of dropped) unwrap(link);
  if (textContent(document).trim() === "") return "";
  return sanitizeNotes(getInnerHTML(document))
    .replace(/(?:<br \/>\s*){3,}/g, "<br /><br />")
    .replace(/^(?:\s|<br \/>)+|(?:\s|<br \/>)+$/g, "");
}

export type KeptLink = { address: string; words: string };

// The links that Show notes written from these Feed notes must hold.
export function keptLinks(
  feedNotesHtml: string,
  droppedLinks: readonly RegExp[]
): KeptLink[] {
  return linksIn(withoutDroppedLinks(feedNotesHtml, droppedLinks)).filter(
    ({ words }) => words !== ""
  );
}

export type ShowNotesRules = {
  droppedLinks: readonly RegExp[];
  // Names no Show notes may hold, though an Episode may say them.
  neverNamed: readonly string[];
};

// Why AI's Show notes, sanitized, can't be published, or null when they can:
// they publish with no one reading them first (ADR 0006).
export function showNotesProblem(
  html: string,
  episode: Pick<Episode, "feedNotesHtml"> & SizedEpisode,
  { droppedLinks, neverNamed }: ShowNotesRules
): string | null {
  const { feedNotesHtml } = episode;
  const document = parseDocument(html);
  // A line break starts a paragraph too, so none can hide behind one.
  const paragraphs = linesOf(document.children, () => false).filter(
    ({ words }) => words.some(({ node }) => hasWords(node))
  ).length;
  if (paragraphs === 0) return "they have no words";
  const most = mostParagraphs(episode);
  if (paragraphs > most) {
    return `they have ${paragraphs} paragraphs, more than ${most}`;
  }
  const text = feedNotesText(html);
  const banned = neverNamed.find((name) =>
    text.toLowerCase().includes(name.toLowerCase())
  );
  if (banned !== undefined) return `they name "${banned}"`;

  const kept = keptLinks(feedNotesHtml, droppedLinks);
  const held = linksIn(html);
  const lacking = kept.find(
    ({ address }) =>
      !held.some((link) => link.address === address && link.words !== "")
  );
  if (lacking) return `they lack the link ${lacking.address}`;
  const added = held.find(
    ({ address }) => !kept.some((link) => link.address === address)
  );
  if (added) return `they add the link ${added.address}`;

  const fallback = withoutDroppedLinks(feedNotesHtml, droppedLinks);
  const known = [
    ...kept.map(({ address }) => address),
    ...addressesIn(feedNotesText(fallback)),
  ].map(bare);
  const spelledOut = addressesIn(text).find(
    (address) => !known.includes(bare(address))
  );
  return spelledOut === undefined
    ? null
    : `they spell out the address "${spelledOut}"`;
}

// The addresses written as words, which a visitor could follow by hand: any
// with a path, and a bare domain with one of the endings sites mostly have. The
// ending must be lowercase, or "M.Div/Th.M." would be one.
const addressesIn = (text: string) =>
  (text.match(ADDRESS) ?? []).map((address) =>
    address.replace(/[^\p{L}\p{N}/]+$/u, "")
  );
const ADDRESS =
  /(?:(?:https?:\/\/|www\.)|\b(?:[\w.+-]+@)?[\w-]+\.(?:[a-z]{2,}\/|(?:com|org|net|edu|gov|info|io|co|tv|fm|church)\b))[^\s'’—]*/g;

// An address as it's often written: without its scheme, "www." or last slash.
const bare = (address: string) =>
  address
    .toLowerCase()
    .replace(/^(?:https?:\/\/|mailto:)/, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");

const linksIn = (html: string): KeptLink[] =>
  getElementsByTagName("a", parseDocument(html)).flatMap((link) => {
    const address = getAttributeValue(link, "href");
    return address === undefined
      ? []
      : [{ address, words: oneLine(textContent(link)) }];
  });

// AI's Show notes, sanitized, with each Margin note in them written as the
// Transcript's note it repeats is saved: a Scripture note as the ESV writes
// its reference, and a book or person note by its name, with its link. One
// that repeats none of `notes` is taken out, so a note in the Show notes is
// held to the same guard. The page sets each in parentheses.
export function withConfirmedNotes(
  html: string,
  notes: readonly MarginNote[]
): string {
  const { document } = eachNote(html, notes, (span, note) => {
    const name = new Text(noteName(note));
    appendChild(
      span,
      note.kind !== "scripture" && note.url !== undefined
        ? new Element("a", { href: note.url }, [name])
        : name
    );
  });
  return sanitizeShowNotes(getInnerHTML(document));
}

// AI's Show notes, sanitized, with each Margin note in them placed for the
// page (`ShowNotes`) as the Transcript's note it repeats, and the reference
// or name of each left out, and why: a hand edit can break one.
export function placedNotes(
  html: string,
  shown: readonly ShownNote[]
): Pick<ShowNotes, "html" | "notes"> & { unplaced: UnplacedNote[] } {
  const notes: ShownNote[] = [];
  const { document, unplaced } = eachNote(html, shown, (span, note) => {
    span.attribs = { "data-shown-note": String(notes.length) };
    notes.push(note);
  });
  return { html: getInnerHTML(document), notes, unplaced };
}

// A note the Show notes held that the page leaves out: its reference or name
// as written there, and why.
export type UnplacedNote = { said: string; reason: string };

// Reads AI's Show notes, sanitized, handing `place` each Margin note in them
// emptied, with the one of `notes` it repeats (`noteKey`). One that repeats
// none, or sits in a link, where its own would be a link in a link, is taken
// out and named in `unplaced`, with why; a span holding no note leaves its
// words.
function eachNote<Note extends MarginNote | ShownNote>(
  html: string,
  notes: readonly Note[],
  place: (span: Element, note: Note) => void
): { document: Document; unplaced: UnplacedNote[] } {
  const document = parseDocument(sanitizeShowNotes(html));
  const unplaced: UnplacedNote[] = [];
  for (const span of getElementsByTagName("span", document)) {
    const kind = getAttributeValue(span, "data-note");
    const said = oneLine(textContent(span));
    const key =
      kind === "scripture"
        ? noteKey({ kind, reference: said })
        : isNamedKind(kind)
          ? noteKey({ kind, name: said })
          : null;
    const note = notes.find((one) => noteKey(one) === key);
    if (key === null) {
      unwrap(span);
    } else if (note === undefined || isInLink(span)) {
      const reason =
        note === undefined
          ? "its Transcript has no such note"
          : "it sits in a link";
      unplaced.push({ said, reason });
      takeOut(span);
    } else {
      for (const child of [...span.children]) removeElement(child);
      place(span, note);
    }
  }
  return { document, unplaced };
}

// Removes a note, with the space before it, so its sentence still reads.
function takeOut(span: Element): void {
  const before = span.prev;
  if (before !== null && isText(before)) {
    before.data = before.data.replace(/\s+$/, "");
  }
  removeElement(span);
}

// What shows as one line before wrapping: its words, each with the dropped
// link it's in, and the line break that ends it, if one does.
type Line = {
  links: Set<Element>;
  words: { node: ChildNode; link: Element | null }[];
  end?: Element;
};

const BLOCKS = ["p", "ul", "ol", "li"];

function linesOf(
  nodes: readonly ChildNode[],
  isDroppedLink: (link: Element) => boolean
): Line[] {
  let line: Line = { links: new Set(), words: [] };
  const lines = [line];
  const startLine = () => {
    line = { links: new Set(), words: [] };
    lines.push(line);
  };
  const read = (node: ChildNode, within: Element | null) => {
    if (isText(node)) {
      line.words.push({ node, link: within });
      if (within) line.links.add(within);
    }
    if (!isTag(node)) return;
    if (node.name === "br") {
      line.end = node;
      startLine();
      return;
    }
    const link = node.name === "a" && isDroppedLink(node) ? node : within;
    if (link) line.links.add(link);
    const isBlock = BLOCKS.includes(node.name);
    if (isBlock) startLine();
    for (const child of node.children) read(child, link);
    if (isBlock) startLine();
  };
  for (const node of nodes) read(node, null);
  return lines;
}

const isInLink = ({ parent }: ChildNode): boolean =>
  parent !== null && isTag(parent) && (parent.name === "a" || isInLink(parent));

const hasWords = (node: ChildNode) => /[\p{L}\p{N}]/u.test(textContent(node));

// Removes the node, and each element around it that it leaves empty.
function removeWithEmptied(node: ChildNode): void {
  const { parent } = node;
  removeElement(node);
  if (parent && isTag(parent) && parent.children.length === 0) {
    removeWithEmptied(parent);
  }
}

function unwrap(link: Element): void {
  for (const child of [...link.children]) {
    removeElement(child);
    prepend(link, child);
  }
  removeElement(link);
}
