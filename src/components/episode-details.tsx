import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { AiNote } from "@/components/ai-note";
import { BookCards } from "@/components/book-cards";
import { EpisodeChapters } from "@/components/episode-chapters";
import { EpisodeListenLinks } from "@/components/episode-listen-links";
import { EpisodeTranscript } from "@/components/episode-transcript";
import { FleuronRule } from "@/components/fleuron-rule";
import { ShowNotesText } from "@/components/show-notes-text";
import { EpisodeActions } from "@/components/episode-actions";
import type { ShownBook } from "@/lib/book-covers";
import type { EpisodePage, ListenCopy, PlayerCopy } from "@/lib/content";
import type { EpisodeListenLink } from "@/lib/episode-listen-links";
import { episodePath } from "@/lib/episode-path";
import type { Episode, EpisodeInSequence } from "@/lib/feed";
import {
  episodeLabel,
  episodeTitle,
  formatListeningTime,
  formatPublishDate,
  publishDateAttribute,
} from "@/lib/format-episode";
import { playableEpisode } from "@/lib/player";
import type { ShowNotes } from "@/lib/show-notes";
import type { ShownTranscript } from "@/lib/transcript";
import { cn, focusRing } from "@/lib/utils";

type Props = {
  sequence: EpisodeInSequence;
  // With nothing in them, they have no section.
  showNotes: ShowNotes;
  // The books the Feed notes link. With none, they have no section.
  books: readonly ShownBook[];
  // With the Episode's Chapters. Null for an Episode without one, which then
  // has neither section.
  transcript: ShownTranscript | null;
  // Shown under Play, each opening the Episode in its app, or the show.
  listenLinks: readonly EpisodeListenLink[];
  copy: EpisodePage;
  listenCopy: ListenCopy;
  playerCopy: PlayerCopy;
};

/**
 * One Episode's page: its number (or bonus label), title, date, and length;
 * its Recap, with a note that AI wrote it, or its Feed notes' excerpt without
 * one; Play and Share and the Episode's Listen links; then its Chapters, where
 * it has any, its Show notes, with their Margin notes, and its Book cards, each
 * with a note when AI wrote it, shorter under a Recap; then its Transcript,
 * which the Chapters head too, and the Episodes published just before and
 * after it.
 */
export function EpisodeDetails({
  sequence,
  showNotes,
  books,
  transcript,
  listenLinks,
  copy,
  listenCopy,
  playerCopy,
}: Props) {
  const { episode, previous, next } = sequence;
  const label = episodeLabel(episode, copy);
  const playable = playableEpisode(episode);
  const notesId = useId();
  // The Recap says in full that AI wrote it, so what follows needn't.
  const aiNote = episode.opening.byAi ? copy.aiNoteAgain : copy.aiNote;
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex flex-col gap-4">
        {label.kind === "labelled" ? (
          <p className="font-ui text-sm font-semibold tracking-widest text-brand-ink uppercase">
            {label.text}
          </p>
        ) : (
          <p className="flex items-baseline gap-3">
            <span className="font-ui text-sm font-semibold tracking-widest text-muted-foreground uppercase">
              {copy.episode}
            </span>{" "}
            <span className="font-display text-6xl leading-none text-brand-display sm:text-7xl">
              {label.number}
            </span>
          </p>
        )}
        <h1 className="font-display text-4xl leading-tight text-balance sm:text-5xl">
          {episode.title}
        </h1>
        <p className="font-ui text-sm font-semibold text-muted-foreground">
          <time dateTime={publishDateAttribute(episode.publishedAt)}>
            {formatPublishDate(episode.publishedAt)}
          </time>{" "}
          ·{" "}
          <span>
            {formatListeningTime(episode.durationSeconds, copy.units)}
          </span>
        </p>
        <div className="flex flex-col gap-2">
          <p className="text-xl">{episode.opening.text}</p>
          {episode.opening.byAi && <AiNote copy={copy.aiNote} />}
        </div>
        <div className="mt-2">
          <EpisodeActions
            episode={playable}
            name={label.kind === "labelled" ? episode.title : label.text}
            title={episodeTitle(episode, copy)}
            path={episodePath(episode)}
            copy={copy}
            playerCopy={playerCopy}
          />
        </div>
        <EpisodeListenLinks links={listenLinks} copy={listenCopy} />
      </header>

      <FleuronRule />

      {/* A single Chapter would only repeat Play. */}
      {transcript && transcript.chapters.length > 1 && (
        <EpisodeChapters
          episode={playable}
          path={episodePath(episode)}
          chapters={transcript.chapters}
          copy={{ ...copy, aiNote }}
        />
      )}

      {showNotes.html !== "" && (
        <section aria-labelledby={notesId} className="flex flex-col gap-4">
          <h2
            id={notesId}
            className="font-ui text-sm font-semibold tracking-widest text-muted-foreground uppercase"
          >
            {copy.showNotes}
          </h2>
          <div className="text-lg [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-3 [&_a:hover]:decoration-2 [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&>ol]:my-4 [&>p]:my-4 [&>ul]:my-4">
            <ShowNotesText showNotes={showNotes} copy={copy.transcript} />
          </div>
          {showNotes.byAi && <AiNote copy={aiNote} />}
        </section>
      )}

      {books.length > 0 && (
        <BookCards books={books} copy={{ ...copy, aiNote }} />
      )}

      {transcript && (
        <EpisodeTranscript
          episode={playable}
          transcript={transcript.paragraphs}
          cleaned={transcript.cleaned}
          chapters={transcript.chapters}
          notes={transcript.notes}
          copy={copy.transcript}
        />
      )}

      <nav
        aria-label={copy.sequence.label}
        className="grid gap-4 border-t pt-8 sm:grid-cols-2"
      >
        {previous && (
          <SequenceLink
            episode={previous}
            direction="previous"
            label={copy.sequence.previous}
          />
        )}
        {next && (
          <SequenceLink
            episode={next}
            direction="next"
            label={copy.sequence.next}
          />
        )}
      </nav>
    </article>
  );
}

function SequenceLink({
  episode,
  direction,
  label,
}: {
  episode: Episode;
  direction: "previous" | "next";
  label: string;
}) {
  return (
    <Link
      href={episodePath(episode)}
      rel={direction === "previous" ? "prev" : "next"}
      className={cn(
        "group -mx-3 flex flex-col gap-1 rounded-md p-3 hover:bg-muted",
        focusRing,
        // Next sits on the right even when there's no previous.
        direction === "next" && "sm:col-start-2 sm:items-end sm:text-right"
      )}
    >
      <span className="flex items-center gap-2 font-ui [&_svg]:size-4 text-sm font-semibold tracking-widest text-muted-foreground uppercase">
        {direction === "previous" && <ArrowLeft aria-hidden="true" />}
        {label}
        {direction === "next" && <ArrowRight aria-hidden="true" />}
      </span>{" "}
      <span className="font-display text-xl text-primary group-hover:underline group-hover:underline-offset-4">
        {episode.title}
      </span>
    </Link>
  );
}
