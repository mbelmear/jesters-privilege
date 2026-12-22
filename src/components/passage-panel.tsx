"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { EpisodePage } from "@/lib/content";
import type { ShownScriptureNote } from "@/lib/margin-notes";
import { passageIn, type Passage } from "@/lib/passage";
import { passageHtml } from "@/lib/passage-html";
import { cn, focusRing } from "@/lib/utils";
import styles from "./passage-panel.module.css";

export type PassagePanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Its note, focused again once the panel closes.
  trigger: React.RefObject<HTMLButtonElement | null>;
  note: ShownScriptureNote;
  copy: EpisodePage["transcript"]["passage"];
};

// What the panel holds: the passage on its way, the passage, or, when the
// Worker gives none (no key on a preview, the ESV API down), only its link.
type Shown =
  | { status: "loading" }
  | { status: "shown"; passage: Passage; html: string }
  | { status: "link-only" };

/**
 * The passage panel: a modal dialog, named for its passage, showing the ESV's
 * text from the Worker's Passage endpoint with Crossway's "(ESV)" on it and a
 * link to the passage on esv.org. Escape, a tap outside or its close button
 * closes it, and focus goes back to the note. It opens with the dialog's
 * fade, which reduced motion stills (globals.css). The text is fetched on the
 * first tap and never stored (ADR 0006). Loaded by ScriptureNote on demand.
 */
export default function PassagePanel({
  open,
  onOpenChange,
  trigger,
  note,
  copy,
}: PassagePanelProps) {
  const [shown, setShown] = useState<Shown>({ status: "loading" });

  // Mounted on the first tap, so this asks once per note and page.
  useEffect(() => {
    let current = true;
    const show = (next: Shown) => {
      if (current) setShown(next);
    };
    const query = new URLSearchParams({ reference: note.reference });
    fetch(`/api/passage?${query}`)
      .then((response) => response.json())
      .then((answer: unknown) => {
        const passage = passageIn(answer);
        show(
          passage === null
            ? { status: "link-only" }
            : { status: "shown", passage, html: passageHtml(passage.html) }
        );
      })
      .catch(() => show({ status: "link-only" }));
    return () => {
      current = false;
    };
  }, [note.reference]);

  const url = shown.status === "shown" ? shown.passage.url : note.url;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={copy.close}
        aria-describedby={undefined}
        className={cn("overflow-y-auto", styles.panel)}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{note.reference}</DialogTitle>
        </DialogHeader>
        {shown.status === "shown" ? (
          <div
            className={cn("font-body text-lg leading-relaxed", styles.passage)}
            // Only the passage's own markup is kept (src/lib/passage-html.ts).
            dangerouslySetInnerHTML={{ __html: shown.html }}
          />
        ) : (
          <p
            role="status"
            className="font-body text-base text-muted-foreground"
          >
            {shown.status === "loading" ? copy.loading.text : copy.failed.text}
          </p>
        )}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "self-start rounded-sm font-ui text-sm font-semibold text-primary underline underline-offset-4",
            focusRing
          )}
        >
          {copy.link.text}
        </a>
      </DialogContent>
    </Dialog>
  );
}
