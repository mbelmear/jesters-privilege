import { createElement, Fragment, type ReactNode } from "react";
import { isTag, isText, type ChildNode } from "domhandler";
import { parseDocument } from "htmlparser2";
import type { EpisodePage } from "@/lib/content";
import type { ShowNotes } from "@/lib/show-notes";
import { NamedNote } from "./named-note";
import { ScriptureNote } from "./scripture-note";

type Props = {
  showNotes: Pick<ShowNotes, "html" | "notes">;
  copy: EpisodePage["transcript"];
};

// The tags the Episode feed lets through (`sanitizeNotes` and
// `sanitizeShowNotes`, src/lib/feed.ts), drawn as they are.
const TAGS = new Set([
  "p",
  "br",
  "a",
  "em",
  "strong",
  "i",
  "b",
  "ul",
  "ol",
  "li",
]);

/**
 * An Episode's Show notes as the page draws them: their sanitized HTML, with
 * each Margin note in them, in parentheses, where the Episode feed placed it.
 * Drawn as elements rather than set as HTML, so a Scripture note can open its
 * passage panel.
 */
export function ShowNotesText({ showNotes: { html, notes }, copy }: Props) {
  const draw = (node: ChildNode): ReactNode => {
    if (isText(node)) return node.data;
    if (!isTag(node)) return null;
    const children = node.children.map(draw);
    const placed = node.attribs["data-shown-note"];
    if (node.name === "span" && placed !== undefined) {
      const note = notes[Number(placed)];
      if (note === undefined) return null;
      return note.kind === "scripture" ? (
        <ScriptureNote note={note} copy={copy} inline />
      ) : (
        <NamedNote note={note} copy={copy} inline />
      );
    }
    if (!TAGS.has(node.name)) return createElement(Fragment, null, ...children);
    const { href, target, rel } = node.attribs;
    return createElement(node.name, { href, target, rel }, ...children);
  };
  return createElement(
    Fragment,
    null,
    ...parseDocument(html).children.map(draw)
  );
}
