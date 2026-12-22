import { getImageProps } from "next/image";
import { useId } from "react";
import { AiNote } from "@/components/ai-note";
import { FleuronRule } from "@/components/fleuron-rule";
import type { ShownBook } from "@/lib/book-covers";
import type { EpisodePage } from "@/lib/content";
import { cn, focusRing } from "@/lib/utils";

type Props = {
  books: readonly ShownBook[];
  copy: Pick<EpisodePage, "aiNote" | "bookCards">;
};

/**
 * An Episode's Book cards: each book the Feed notes link, with its cover, or
 * a framed blank in its place, its title and its author. The whole card opens
 * the Jesters' link. A note says AI wrote them, and Open Library is credited
 * where a cover came from it.
 */
export function BookCards({ books, copy }: Props) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2
        id={headingId}
        className="font-ui text-sm font-semibold tracking-widest text-muted-foreground uppercase"
      >
        {copy.bookCards.title}
      </h2>
      <ul className="grid gap-6 sm:grid-cols-2">
        {books.map((book) => (
          <li
            key={book.url}
            className="relative grid grid-cols-[7rem_1fr] items-start gap-4"
          >
            <BookCover book={book} copy={copy.bookCards} />
            <div className="flex min-w-0 flex-col gap-1">
              {/* Stretched over the card, up to halfway to the next. */}
              <a
                href={book.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "rounded-sm font-display text-xl leading-tight text-primary after:absolute after:-inset-3 hover:underline",
                  focusRing
                )}
              >
                {book.title}
              </a>
              {book.author !== null && (
                <p className="font-ui text-sm font-semibold text-muted-foreground">
                  {book.author}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <AiNote copy={copy.aiNote} />
      {books.some(({ cover }) => cover?.fromOpenLibrary) && (
        <p className="text-sm text-muted-foreground">
          <a
            href={copy.bookCards.openLibrary.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("rounded-sm underline", focusRing)}
          >
            {copy.bookCards.openLibrary.label.text}
          </a>
        </p>
      )}
    </section>
  );
}

function BookCover({
  book: { title, cover },
  copy,
}: {
  book: ShownBook;
  copy: EpisodePage["bookCards"];
}) {
  if (cover === null) {
    return (
      <div className="flex aspect-4/5 flex-col justify-center gap-3 border-4 border-frame bg-card p-3 text-center shadow-md">
        <FleuronRule />
        <p className="font-ui text-sm">{copy.noCover.text}</p>
      </div>
    );
  }
  const alt = `${copy.coverOf} ${title}`;
  // Already the one size the card needs (scripts/cover-files.ts), so it's
  // asked for as it is: the image loader knows only the content's images.
  const { props } = getImageProps({
    src: cover.src,
    width: cover.width,
    height: cover.height,
    alt,
    unoptimized: true,
    // Jest doesn't read next.config.ts's loaderFile (picture.tsx).
    loader: ({ src }) => src,
  });
  // eslint-disable-next-line @next/next/no-img-element -- made at its one size, above
  return <img {...props} alt={alt} className="h-auto w-full shadow-md" />;
}
