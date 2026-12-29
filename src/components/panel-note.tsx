"use client";

import {
  Suspense,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { MarginNote } from "@/lib/margin-notes";
import { cn, focusRing } from "@/lib/utils";
import { InlineNote, NoteLabel } from "./note-parts";

// What a note hands the panel it opens.
export type OpenedPanel = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The note, focused again once the panel closes.
  trigger: RefObject<HTMLButtonElement | null>;
};

type Props = {
  kind: MarginNote["kind"];
  // Read before the note's words: "Scripture", "Person".
  label: string;
  // The reference or name it shows.
  text: string;
  inline: boolean;
  // Fetches the panel's chunk, as a finger or pointer nears the note.
  loadPanel: () => Promise<unknown>;
  // The panel, from that chunk (React's `lazy`).
  panel: (opened: OpenedPanel) => ReactNode;
};

/**
 * A Margin note a tap opens a panel from, beside its line in the Transcript or
 * in parentheses in the Show notes, set in the interface's face and the
 * brand's ink so it's never read as anyone's words. The panel, with Radix, is
 * its own chunk, so the page ships only the notes.
 */
export function PanelNote({
  kind,
  label,
  text,
  inline,
  loadPanel,
  panel,
}: Props) {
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
      {...(!inline && { "data-note": kind })}
      className={cn(
        inline
          ? "rounded-sm hover:underline hover:underline-offset-3"
          : "inline-flex items-baseline gap-2 self-start rounded-sm border-l-2 border-brand px-2 py-1 font-ui text-sm font-semibold text-brand-ink hover:underline hover:underline-offset-3",
        focusRing
      )}
    >
      <NoteLabel label={label} inline={inline} />
      {text}
    </button>
  );
  return (
    <>
      {inline ? <InlineNote kind={kind}>{button}</InlineNote> : button}
      {opened && (
        <Suspense fallback={null}>
          {panel({ open, onOpenChange: setOpen, trigger })}
        </Suspense>
      )}
    </>
  );
}
