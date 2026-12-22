import type { EpisodePage } from "@/lib/content";
import type { ShownNamedNote } from "@/lib/margin-notes";
import { cn, focusRing } from "@/lib/utils";
import { INLINE_NOTE } from "./scripture-note";

type Props = {
  note: ShownNamedNote;
  copy: Pick<EpisodePage["transcript"], "book" | "person">;
  // In the Show notes' text, in parentheses, rather than in the Transcript's
  // margin.
  inline?: boolean;
};

/**
 * A book or person Margin note: the name a speaker quotes or mentions, beside
 * its line in the Transcript or in parentheses in the Show notes, set like a
 * Scripture note so it's never read as anyone's words. It links where the
 * Feed notes give a link, opening in a new tab as their links do.
 */
export function NamedNote({ note, copy, inline = false }: Props) {
  const label = (
    <span
      className={
        inline
          ? "sr-only"
          : "text-xs tracking-widest text-muted-foreground uppercase"
      }
    >
      {inline ? `${copy[note.kind]} ` : copy[note.kind]}
    </span>
  );
  const space = inline ? "" : " ";
  const name =
    note.url === null ? (
      <span>
        {label}
        {space}
        {note.name}
      </span>
    ) : (
      <a
        href={note.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "rounded-sm underline underline-offset-3 hover:decoration-2",
          focusRing
        )}
      >
        {label}
        {space}
        {note.name}
      </a>
    );
  return inline ? (
    <span data-note={note.kind} className={INLINE_NOTE}>
      ({name})
    </span>
  ) : (
    <span
      data-note={note.kind}
      className="self-start border-l-2 border-brand px-2 py-1 font-ui text-sm font-semibold text-brand-ink"
    >
      {name}
    </span>
  );
}
