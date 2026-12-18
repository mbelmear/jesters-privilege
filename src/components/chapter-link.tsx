"use client";

import type { MouseEvent } from "react";
import type { Chapter } from "@/lib/chapters";
import type { PlayableEpisode } from "@/lib/feed";
import { formatDuration } from "@/lib/format-duration";
import { momentPath } from "@/lib/moment";
import { cn, focusRing } from "@/lib/utils";
import { reportPlayerError, usePlayer } from "./player-provider";

type Props = {
  episode: PlayableEpisode;
  // The Episode page's path.
  path: string;
  chapter: Chapter;
  // Read before the time, as a Transcript timestamp's is: "Play from 4:05".
  playFrom: string;
};

/**
 * A Chapter as a Moment link. A tap plays the Episode from there, as a
 * Transcript timestamp does. Opened any other way (in a new tab, copied, or
 * before the player starts), it's an ordinary link to the moment.
 */
export function ChapterLink({ episode, path, chapter, playFrom }: Props) {
  const player = usePlayer();
  const { startSeconds, title } = chapter;

  function play(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    if (!player) return;
    event.preventDefault();
    player.play(episode, { at: startSeconds }).catch(reportPlayerError);
  }

  return (
    <a
      href={momentPath(path, startSeconds)}
      onClick={play}
      className={cn(
        "group -mx-2 grid grid-cols-[3.5rem_1fr] items-baseline gap-x-2 rounded-md px-2 py-2 hover:bg-muted sm:grid-cols-[4rem_1fr]",
        focusRing
      )}
    >
      <span className="px-1 text-right font-ui text-xs font-semibold text-brand-ink tabular-nums">
        <span className="sr-only">{playFrom} </span>
        {formatDuration(startSeconds)}
      </span>{" "}
      <span className="text-lg text-primary group-hover:underline group-hover:underline-offset-4">
        {title}
      </span>
    </a>
  );
}
