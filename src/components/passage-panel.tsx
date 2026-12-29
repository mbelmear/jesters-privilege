"use client";

import { useEffect, useState } from "react";
import type { EpisodePage } from "@/lib/content";
import type { ShownScriptureNote } from "@/lib/margin-notes";
import { passageIn, type Passage } from "@/lib/passage";
import { passageHtml } from "@/lib/passage-html";
import { cn } from "@/lib/utils";
import { NotePanel } from "./note-panel";
import type { OpenedPanel } from "./panel-note";
import styles from "./passage-panel.module.css";

type Props = OpenedPanel & {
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
 * The passage panel: the ESV's text from the Worker's Passage endpoint, with
 * Crossway's "(ESV)" on it and a link to the passage on esv.org. The text is
 * fetched on the first tap and never stored (ADR 0006). Loaded by ScriptureNote
 * on demand.
 */
export default function PassagePanel({ note, copy, ...opened }: Props) {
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
    <NotePanel
      {...opened}
      title={note.reference}
      closeLabel={copy.close}
      link={{ href: url, text: copy.link.text }}
    >
      {shown.status === "shown" ? (
        <div
          className={cn("font-body text-lg leading-relaxed", styles.passage)}
          // Only the passage's own markup is kept (src/lib/passage-html.ts).
          dangerouslySetInnerHTML={{ __html: shown.html }}
        />
      ) : (
        <p role="status" className="font-body text-base text-muted-foreground">
          {shown.status === "loading" ? copy.loading.text : copy.failed.text}
        </p>
      )}
    </NotePanel>
  );
}
