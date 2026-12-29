import type { EpisodePage } from "@/lib/content";
import type { ShownNamedNote } from "@/lib/margin-notes";
import { cn, focusRing } from "@/lib/utils";
import { InlineNote, NoteLabel } from "./note-parts";

type Props = {
  note: ShownNamedNote;
  copy: Pick<EpisodePage["transcript"], "book" | "person">;
  // In the Show notes' text, in parentheses, rather than in the Transcript's
  // margin.
  inline?: boolean;
};

/**
 * A book Margin note, or a person's with no Person card: the name a speaker
 * quotes or mentions, beside its line in the Transcript or in parentheses in
 * the Show notes, set like a Scripture note so it's never read as anyone's
 * words. It links where the Feed notes give a link, opening in a new tab as
 * their links do.
 */
export function NamedNote({ note, copy, inline = false }: Props) {
  const label = <NoteLabel label={copy[note.kind]} inline={inline} />;
  // Only the name is underlined, not its label.
  const name =
    note.url === null ? (
      <span>
        {label}
        {note.name}
      </span>
    ) : (
      <a
        href={note.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("rounded-sm", focusRing)}
      >
        {label}
        <span className="underline underline-offset-3 hover:decoration-2">
          {note.name}
        </span>
      </a>
    );
  return inline ? (
    <InlineNote kind={note.kind}>{name}</InlineNote>
  ) : (
    <span
      data-note={note.kind}
      className="self-start border-l-2 border-brand px-2 py-1 font-ui text-sm font-semibold text-brand-ink"
    >
      {name}
    </span>
  );
}
