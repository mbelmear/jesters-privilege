"use client";

import { lazy, Suspense, useRef, useState } from "react";
import type { EpisodePage } from "@/lib/content";
import type { ShownScriptureNote } from "@/lib/margin-notes";
import { cn, focusRing } from "@/lib/utils";

type Props = {
  note: ShownScriptureNote;
  copy: EpisodePage["transcript"];
  // In the Show notes' text, in parentheses, rather than in the Transcript's
  // margin.
  inline?: boolean;
};

// The panel, with Radix, is its own chunk: fetched when a finger or pointer
// nears a note, so the page ships only the notes.
const loadPanel = () => import("./passage-panel");
const PassagePanel = lazy(loadPanel);

// A Margin note in the Show notes' text: smaller, in the interface's face and
// the brand's ink.
export const INLINE_NOTE = "font-ui text-base font-semibold text-brand-ink";

/**
 * A Scripture Margin note beside its line in the Transcript, or in
 * parentheses in the Show notes: the passage a speaker quotes or names, set in
 * the interface's face and the brand's ink so it's never read as anyone's
 * words. A tap opens the passage panel.
 */
export function ScriptureNote({ note, copy, inline = false }: Props) {
  const [open, setOpen] = useState(false);
  // The panel stays mounted after the first open, keeping what it fetched.
  const [opened, setOpened] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const button = (
    <button
      ref={trigger}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      onPointerEnter={loadPanel}
      onTouchStart={loadPanel}
      onFocus={loadPanel}
      onClick={() => {
        setOpened(true);
        setOpen(true);
      }}
      {...(!inline && { "data-note": note.kind })}
      className={cn(
        inline
          ? "rounded-sm hover:underline hover:underline-offset-3"
          : "inline-flex items-baseline gap-2 self-start rounded-sm border-l-2 border-brand px-2 py-1 font-ui text-sm font-semibold text-brand-ink hover:underline hover:underline-offset-3",
        focusRing
      )}
    >
      <span
        className={
          inline
            ? "sr-only"
            : "text-xs tracking-widest text-muted-foreground uppercase"
        }
      >
        {inline ? `${copy.scripture} ` : copy.scripture}
      </span>
      {!inline && " "}
      {note.reference}
    </button>
  );
  return (
    <>
      {inline ? (
        <span data-note={note.kind} className={INLINE_NOTE}>
          ({button})
        </span>
      ) : (
        button
      )}
      {opened && (
        <Suspense fallback={null}>
          <PassagePanel
            open={open}
            onOpenChange={setOpen}
            trigger={trigger}
            note={note}
            copy={copy.passage}
          />
        </Suspense>
      )}
    </>
  );
}
