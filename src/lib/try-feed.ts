// Whether the site could build from a feed, before pointing the site at it:
// reads the feed at `url` with the same rules the build uses, lists the
// page each Episode would get, then what the build would warn of, such as
// Feed notes that keep their footer. Run by scripts/try-feed.ts.
import { downloadText, errorMessage, type Fetch } from "./download";
import { episodePath } from "./episode-path";
import { parseFeed, type Episode } from "./feed";

export type TryFeedIO = {
  fetch: Fetch;
  log: (line: string) => void;
};

// Returns the exit code.
export async function tryFeed(url: string, io: TryFeedIO): Promise<number> {
  let episodes: Episode[];
  const warnings: string[] = [];
  try {
    episodes = parseFeed(await downloadText("Feed", url, io.fetch), {
      warn: (message) => warnings.push(message),
    });
  } catch (error: unknown) {
    io.log(`The site can't build from ${url}: ${errorMessage(error)}`);
    return 1;
  }
  io.log(`The site can build from ${url}: ${episodes.length} Episodes`);
  for (const episode of episodes) {
    io.log(`  ${episodePath(episode)}  ${episode.title}`);
  }
  for (const warning of warnings) io.log(warning);
  return 0;
}
