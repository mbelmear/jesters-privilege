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
  // Beside the title: a person's dates.
  subtitle?: string | null;
  // The id of the words a screen reader reads after the title, if any.
  describedBy?: string;
  closeLabel: string;
  // Where to read on, in a new tab.
  link: { href: string; text: string };
  children: ReactNode;
};

/**
 * The panel a Margin note opens: a modal dialog, named for what the note points
 * at, with a link to read on. Escape, a tap outside or its close button closes
 * it, and focus goes back to the note. It opens with the dialog's fade, which
 * reduced motion stills (globals.css).
 */
export function NotePanel({
  open,
  onOpenChange,
  trigger,
  title,
  subtitle = null,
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
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {subtitle !== null && (
            <p className="font-ui text-sm font-semibold text-muted-foreground">
              {subtitle}
            </p>
          )}
        </DialogHeader>
        {children}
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
      </DialogContent>
    </Dialog>
  );
}
