"use client";

import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn, focusRing } from "@/lib/utils";
import styles from "./note-panel.module.css";
import type { OpenedPanel } from "./panel-note";

type Props = OpenedPanel & {
  // What the panel is named for: a passage's reference, a person's name.
  title: string;
  // Under the title: a person's dates, and their picture's credit.
  subtitle?: ReactNode;
  // Before the title, on its left: a picture of the person.
  picture?: ReactNode;
  // The id of the words a screen reader reads after the title, if any.
  describedBy?: string;
  closeLabel: string;
  // Where to read on, in a new tab, if anywhere.
  link?: { href: string; text: string };
  children: ReactNode;
};

/**
 * The panel a Margin note opens: a modal dialog, named for what the note points
 * at, with a link to read on where it has one. Escape, a tap outside or its
 * close button closes it, and focus goes back to the note. It opens with the
 * dialog's fade, which reduced motion stills (globals.css).
 */
export function NotePanel({
  open,
  onOpenChange,
  trigger,
  title,
  subtitle,
  picture,
  describedBy,
  closeLabel,
  link,
  children,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={closeLabel}
        aria-describedby={describedBy}
        className={cn("overflow-y-auto", styles.panel)}
        // With no link to read on, the panel itself takes focus, not whatever
        // small print comes first in it.
        onOpenAutoFocus={(event) => {
          if (link || !(event.currentTarget instanceof HTMLElement)) return;
          event.preventDefault();
          event.currentTarget.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        <div className={cn(picture !== undefined && "flex items-start gap-4")}>
          {picture}
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {subtitle}
          </DialogHeader>
        </div>
        {children}
        {link && (
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "self-start rounded-sm font-ui text-sm font-semibold text-primary underline underline-offset-4",
              focusRing
            )}
          >
            {link.text}
          </a>
        )}
      </DialogContent>
    </Dialog>
  );
}
