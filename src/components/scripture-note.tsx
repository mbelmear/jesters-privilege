"use client";

import { lazy } from "react";
import type { EpisodePage } from "@/lib/content";
import type { ShownScriptureNote } from "@/lib/margin-notes";
import { PanelNote } from "./panel-note";

type Props = {
  note: ShownScriptureNote;
  copy: EpisodePage["transcript"];
  // In the Show notes' text, in parentheses, rather than in the Transcript's
  // margin.
  inline?: boolean;
};

const loadPanel = () => import("./passage-panel");
const PassagePanel = lazy(loadPanel);

/**
 * A Scripture Margin note: the passage a speaker quotes, names or alludes to. A
 * tap opens the passage panel.
 */
export function ScriptureNote({ note, copy, inline = false }: Props) {
  return (
    <PanelNote
      kind={note.kind}
      label={copy.scripture}
      text={note.reference}
      inline={inline}
      loadPanel={loadPanel}
      panel={(opened) => (
        <PassagePanel {...opened} note={note} copy={copy.passage} />
      )}
    />
  );
}
