import { useId } from "react";
import { AiNote } from "@/components/ai-note";
import { ChapterLink } from "@/components/chapter-link";
import type { Chapter } from "@/lib/chapters";
import type { EpisodePage } from "@/lib/content";
import type { PlayableEpisode } from "@/lib/feed";

type Props = {
  episode: PlayableEpisode;
  // The Episode page's path.
  path: string;
  // In the order they start.
  chapters: readonly Chapter[];
  copy: Pick<EpisodePage, "aiNote" | "chapters" | "transcript">;
};

/**
 * An Episode's Chapters, each a Moment link, with a note that AI wrote them.
 */
export function EpisodeChapters({ episode, path, chapters, copy }: Props) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2
        id={headingId}
        className="font-ui text-sm font-semibold tracking-widest text-muted-foreground uppercase"
      >
        {copy.chapters}
      </h2>
      <ol className="flex flex-col">
        {chapters.map((chapter) => (
          <li key={chapter.startSeconds}>
            <ChapterLink
              episode={episode}
              path={path}
              chapter={chapter}
              playFrom={copy.transcript.playFrom}
            />
          </li>
        ))}
      </ol>
      <AiNote copy={copy.aiNote} />
    </section>
  );
}
