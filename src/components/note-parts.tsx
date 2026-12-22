import type { ReactNode } from "react";
import type { MarginNote } from "@/lib/margin-notes";

// What a Margin note of either kind is drawn from.

/**
 * A note's kind, read before its reference or name: small capitals in the
 * Transcript's margin, and for screen readers only in the Show notes' text.
 */
export function NoteLabel({
  label,
  inline,
}: {
  label: string;
  inline: boolean;
}) {
  return inline ? (
    <span className="sr-only">{label} </span>
  ) : (
    <>
      <span className="text-xs tracking-widest text-muted-foreground uppercase">
        {label}
      </span>{" "}
    </>
  );
}

/**
 * A note in the Show notes' text: in parentheses, smaller, in the interface's
 * face and the brand's ink, so it's never read as the Jesters' words.
 */
export function InlineNote({
  kind,
  children,
}: {
  kind: MarginNote["kind"];
  children: ReactNode;
}) {
  return (
    <span
      data-note={kind}
      className="font-ui text-base font-semibold text-brand-ink"
    >
      ({children})
    </span>
  );
}
