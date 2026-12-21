"use client";

import { lazy, Suspense, useRef, useState } from "react";
import type { EpisodePage } from "@/lib/content";
import type { ShownNote } from "@/lib/margin-notes";
import { cn, focusRing } from "@/lib/utils";

type Props = {
  note: ShownNote;
  copy: EpisodePage["transcript"];
};

// The panel, with Radix, is its own chunk: fetched when a finger or pointer
// nears a note, so the page ships only the notes.
const loadPanel = () => import("./passage-panel");
const PassagePanel = lazy(loadPanel);

/**
 * A Scripture Margin note beside its line in the Transcript: the passage a
 * speaker quotes or names, set in the interface's face and the brand's ink so
 * it's never read as speech. A tap opens the passage panel.
 */
export function ScriptureNote({ note, copy }: Props) {
  const [open, setOpen] = useState(false);
  // The panel stays mounted after the first open, keeping what it fetched.
  const [opened, setOpened] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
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
        className={cn(
          "inline-flex items-baseline gap-2 self-start rounded-sm border-l-2 border-brand px-2 py-1 font-ui text-sm font-semibold text-brand-ink hover:underline hover:underline-offset-3",
          focusRing
        )}
      >
        <span className="text-xs tracking-widest text-muted-foreground uppercase">
          {copy.scripture}
        </span>{" "}
        {note.reference}
      </button>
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
