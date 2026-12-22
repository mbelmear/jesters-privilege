"use client";

import { Fragment, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import type { Chapter } from "@/lib/chapters";
import type { EpisodePage } from "@/lib/content";
import type { PlayableEpisode } from "@/lib/feed";
import { noteKey, type ShownNote } from "@/lib/margin-notes";
import { formatDuration } from "@/lib/format-duration";
import { currentParagraph, type Transcript } from "@/lib/transcript";
import { cn, focusRing } from "@/lib/utils";
import { reportPlayerError, useLoadedEpisode } from "./player-provider";
import { NamedNote } from "./named-note";
import { ScriptureNote } from "./scripture-note";

type Props = {
  episode: PlayableEpisode;
  transcript: Transcript;
  // Whether AI cleaned it, which its note says.
  cleaned: boolean;
  // Each starts where one of the paragraphs does, and its title heads it.
  chapters: readonly Chapter[];
  // Margin notes, in order, each beside the paragraph holding its cue.
  notes: readonly ShownNote[];
  copy: EpisodePage["transcript"];
};

// How many paragraphs the collapsed Transcript shows, the last fading out.
const PREVIEW_PARAGRAPHS = 2;

// The preview's fade, inline rather than Tailwind's mask utility: that one
// adds 2 KB (about 300 bytes gzipped) to the stylesheet every page loads before
// its first paint, enough to tip the simple home mockup over its Lighthouse
// budget (#23).
const PREVIEW_FADE = {
  maskImage: "linear-gradient(to bottom, currentColor 30%, transparent)",
};

/**
 * An Episode's Transcript, with each paragraph's timestamp in the margin like
 * a verse number. Tapping one plays the Episode from there, and the paragraph
 * being spoken is highlighted (never scrolled to: the reader may be elsewhere).
 * Each Chapter's title is a heading over the paragraph it starts with, and
 * each Margin note sits under the words of the paragraph it's in.
 * It opens collapsed to a faded preview; the paragraphs past it are in the
 * page's HTML all along, for search engines, but hidden until the reader
 * opens it in full.
 */
export function EpisodeTranscript({
  episode,
  transcript,
  cleaned,
  chapters,
  notes,
  copy,
}: Props) {
  const titles = new Map(chapters.map((c) => [c.startSeconds, c.title]));
  const { player, loaded } = useLoadedEpisode(episode.guid);
  const headingId = useId();
  const [expanded, setExpanded] = useState(false);
  const collapsed = !expanded && transcript.length > PREVIEW_PARAGRAPHS;
  // Where the reader carries on once the Transcript opens in full.
  const continuation = useRef<HTMLButtonElement>(null);
  // Only while this Episode is the one in the player.
  const current = loaded ? currentParagraph(transcript, loaded.position) : null;

  function expand() {
    flushSync(() => setExpanded(true));
    continuation.current?.focus();
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2
        id={headingId}
        className="font-ui text-sm font-semibold tracking-widest text-muted-foreground uppercase"
      >
        {copy.title}
      </h2>
      {/* Upright: the body italic isn't preloaded, so it would be fetched
          before first paint. */}
      <p className="text-base text-muted-foreground">
        {(cleaned ? copy.cleanedNote : copy.machineNote).text}
      </p>
      <div
        className="flex flex-col gap-1"
        style={collapsed ? PREVIEW_FADE : undefined}
      >
        {transcript.map(({ startSeconds, text }, i) => {
          const hidden = collapsed && i >= PREVIEW_PARAGRAPHS;
          const title = titles.get(startSeconds);
          const next = transcript[i + 1]?.startSeconds ?? Infinity;
          const beside = notes.filter(
            (note) =>
              note.startSeconds >= startSeconds && note.startSeconds < next
          );
          return (
            <Fragment key={startSeconds}>
              {title !== undefined && (
                <h3
                  hidden={hidden}
                  className="pt-4 font-display text-xl leading-snug text-balance"
                >
                  {title}
                </h3>
              )}
              <div
                data-paragraph
                hidden={hidden}
                aria-current={i === current ? "true" : undefined}
                className="-mx-2 grid grid-cols-[3.5rem_1fr] gap-x-2 rounded-md px-2 py-2 aria-[current=true]:bg-muted sm:grid-cols-[4rem_1fr]"
              >
                <button
                  type="button"
                  ref={i === PREVIEW_PARAGRAPHS ? continuation : undefined}
                  onClick={() =>
                    player
                      ?.play(episode, { at: startSeconds })
                      .catch(reportPlayerError)
                  }
                  className={cn(
                    "-mt-0.5 min-h-6 self-start rounded-sm px-1 py-1 text-right font-ui text-xs font-semibold text-brand-ink tabular-nums hover:underline hover:underline-offset-3",
                    focusRing
                  )}
                >
                  <span className="sr-only">{copy.playFrom} </span>
                  {formatDuration(startSeconds)}
                </button>
                <div className="flex flex-col gap-2">
                  <p className="text-lg leading-relaxed">{text}</p>
                  {beside.map((note) => {
                    const key = `${note.startSeconds} ${noteKey(note)}`;
                    return note.kind === "scripture" ? (
                      <ScriptureNote key={key} note={note} copy={copy} />
                    ) : (
                      <NamedNote key={key} note={note} copy={copy} />
                    );
                  })}
                </div>
              </div>
            </Fragment>
          );
        })}
      </div>
      {collapsed && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={expand}
        >
          {copy.expand}
        </Button>
      )}
    </section>
  );
}
