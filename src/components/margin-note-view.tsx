import type { EpisodePage } from "@/lib/content";
import type { ShownNote } from "@/lib/margin-notes";
import { NamedNote } from "./named-note";
import { ScriptureNote } from "./scripture-note";

type Props = {
  note: ShownNote;
  copy: EpisodePage["transcript"];
  // In the Show notes' text, in parentheses, rather than in the Transcript's
  // margin.
  inline?: boolean;
};

/** A Margin note of either kind, wherever it sits. */
export function MarginNoteView({ note, copy, inline = false }: Props) {
  return note.kind === "scripture" ? (
    <ScriptureNote note={note} copy={copy} inline={inline} />
  ) : (
    <NamedNote note={note} copy={copy} inline={inline} />
  );
}
