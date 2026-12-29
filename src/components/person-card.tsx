"use client";

import { getImageProps } from "next/image";
import { useId } from "react";
import type { EpisodePage } from "@/lib/content";
import {
  CC_LICENCES,
  isCcLicence,
  PICTURE,
  type PersonCard as Card,
  type PersonPicture,
} from "@/lib/people";
import { cn, focusRing } from "@/lib/utils";
import { NotePanel } from "./note-panel";
import type { OpenedPanel } from "./panel-note";

type Copy = EpisodePage["transcript"]["personCard"];

type Props = OpenedPanel & {
  card: Card;
  copy: Copy;
};

/**
 * The Person card: who someone named in a Margin note is and what they're known
 * for, with their picture where one is free to use, from src/content/people.ts.
 * Loaded by PersonNote on demand, so the page fetches no picture until a card
 * opens.
 */
export default function PersonCard({ card, copy, ...opened }: Props) {
  const aboutId = useId();
  const { name, years, about, picture } = card;
  return (
    <NotePanel
      {...opened}
      title={name}
      picture={picture && <Portrait picture={picture} />}
      subtitle={
        <>
          {years !== null && (
            <p className="font-ui text-sm font-semibold text-muted-foreground">
              {years}
            </p>
          )}
          {picture && <Credit picture={picture} copy={copy} />}
        </>
      }
      describedBy={aboutId}
      closeLabel={copy.close}
    >
      <p id={aboutId} className="font-body text-lg leading-relaxed">
        {about.text.map((run) =>
          typeof run === "string" ? run : <em key={run.em}>{run.em}</em>
        )}
      </p>
    </NotePanel>
  );
}

function Portrait({ picture: { src, alt } }: { picture: PersonPicture }) {
  // Already the one size the card needs, so it's asked for as it is, as a Book
  // card's cover is.
  const { props } = getImageProps({
    src,
    ...PICTURE,
    alt,
    unoptimized: true,
    // Jest doesn't read next.config.ts's loaderFile (picture.tsx).
    loader: ({ src }) => src,
  });
  return (
    // eslint-disable-next-line @next/next/no-img-element -- made at its one size, above
    <img
      {...props}
      alt={alt}
      style={{ width: "7rem" }}
      className="h-auto shrink-0 border-4 border-frame shadow-md"
    />
  );
}

// The small print under the name: who made the picture, and, for a Creative
// Commons photo, the links and the word its licence asks for.
function Credit({
  picture: { credit, source, rights },
  copy,
}: {
  picture: PersonPicture;
  copy: Copy;
}) {
  const link = (href: string, text: string) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("rounded-sm underline underline-offset-3", focusRing)}
    >
      {text}
    </a>
  );
  return (
    <p className="font-ui text-xs text-muted-foreground">
      {isCcLicence(rights) ? (
        <>
          {link(source, credit)}, {link(CC_LICENCES[rights], rights)},{" "}
          {copy.cropped}
        </>
      ) : (
        credit
      )}
    </p>
  );
}
