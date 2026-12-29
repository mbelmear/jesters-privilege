"use client";

import { lazy } from "react";
import type { EpisodePage } from "@/lib/content";
import type { PersonCard as Card } from "@/lib/people";
import { PanelNote } from "./panel-note";

type Props = {
  card: Card;
  copy: Pick<EpisodePage["transcript"], "person" | "personCard">;
  // In the Show notes' text, in parentheses, rather than in the Transcript's
  // margin.
  inline?: boolean;
};

const loadPanel = () => import("./person-card");
const PersonCard = lazy(loadPanel);

/**
 * A person Margin note whose person has a Person card: their full name, however
 * the speaker said it. A tap opens the card.
 */
export function PersonNote({ card, copy, inline = false }: Props) {
  return (
    <PanelNote
      kind="person"
      label={copy.person}
      text={card.name}
      inline={inline}
      loadPanel={loadPanel}
      panel={(opened) => (
        <PersonCard {...opened} card={card} copy={copy.personCard} />
      )}
    />
  );
}
