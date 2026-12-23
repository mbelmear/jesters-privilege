// Where an Episode's page is. Apart from the feed module, so the player bar
// can link a page without sending the browser the feed's parser.
import type { PlayableEpisode } from "./feed";

// The Episode's page on the site.
export function episodePath(episode: PlayableEpisode): string {
  return ["/episodes", ...episodeAddress(episode)].join("/");
}

// The segments of the Episode's page under /episodes: ["4"], or ["bonus",
// "<slug>"] for an unnumbered Episode.
export function episodeAddress(episode: PlayableEpisode): string[] {
  switch (episode.type) {
    case "full":
      return [String(episode.number)];
    case "bonus":
    case "trailer":
      return ["bonus", episode.slug];
    default: {
      const unhandled: never = episode;
      return unhandled;
    }
  }
}
