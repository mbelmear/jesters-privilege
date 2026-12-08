import { FinishedMark } from "@/components/finished-mark";
import type { EpisodePage } from "@/lib/content";
import type { Episode } from "@/lib/feed";
import {
  formatListeningTime,
  formatPublishDate,
  publishDateAttribute,
} from "@/lib/format-episode";

type Props = {
  episode: Episode;
  units: EpisodePage["units"];
  finished: string;
};

/**
 * An Episode's date and length on the Episodes page, then a check once it's
 * heard to the end on this device. The featured card and every row share it,
 * so they space and align alike.
 */
export function ArchiveDetails({ episode, units, finished }: Props) {
  return (
    <p className="flex flex-wrap gap-x-2 font-ui text-sm font-semibold text-muted-foreground">
      <time dateTime={publishDateAttribute(episode.publishedAt)}>
        {formatPublishDate(episode.publishedAt)}
      </time>
      <span aria-hidden="true">·</span>
      <span>{formatListeningTime(episode.durationSeconds, units)}</span>
      <FinishedMark guid={episode.guid} label={finished} />
    </p>
  );
}
