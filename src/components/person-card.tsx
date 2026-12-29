"use client";

import { useId } from "react";
import type { EpisodePage } from "@/lib/content";
import type { PersonCard as Card } from "@/lib/people";
import { NotePanel } from "./note-panel";
import type { OpenedPanel } from "./panel-note";

type Props = OpenedPanel & {
  card: Card;
  copy: EpisodePage["transcript"]["personCard"];
};

/**
 * The Person card: who someone named in a Margin note is, what they're known
 * for, and where to learn more, from src/content/people.ts. Loaded by
 * PersonNote on demand.
 */
export default function PersonCard({ card, copy, ...opened }: Props) {
  const aboutId = useId();
  return (
    <NotePanel
      {...opened}
      title={card.name}
      subtitle={card.years}
      describedBy={aboutId}
      closeLabel={copy.close}
      link={{
        href: card.link.href,
        text: `${copy.more.text} ${card.link.site}`,
      }}
    >
      <p id={aboutId} className="font-body text-lg leading-relaxed">
        {card.about.text.map((run) =>
          typeof run === "string" ? run : <em key={run.em}>{run.em}</em>
        )}
      </p>
    </NotePanel>
  );
}
