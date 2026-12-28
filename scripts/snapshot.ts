// Asks the feed's source once per build, before `next build`, for everything
// the build reads: the Episodes, every Episode's Transcript (the host's where
// the feed links one, the site's own from the `transcripts` branch otherwise,
// ADR 0003) and AI-written pieces (from the same branch, ADR 0006), the covers
// of their Book cards (from Open Library, saved into public/covers/), and each
// podcast app's lookup of them. It writes the answer to one snapshot, which
// every page and the build manifest read (src/lib/episode-feed.ts). A feed or a
// saved file that can't be read fails here, so the last good deploy stays live
// (ADR 0001, #412); an Episode with no Transcript or AI-written piece yet, or
// left without a cover or a Listen link, is named in the log and never fails
// the build.
// Usage: npm run snapshot (run by build and dev)
import { feed, FEED_SNAPSHOT, feedSnapshot } from "@/content/feed";
import { coverFiles } from "./cover-files";

coverFiles()
  .then((covers) => feed.lookUp({ covers }))
  .then(async (snapshot) => {
    await feedSnapshot.write(snapshot);
    console.log(
      `Wrote ${FEED_SNAPSHOT}: the feed, ${snapshot.transcripts.size} Episodes' Transcripts, ${snapshot.pieces.size} Episodes' AI-written pieces, ${snapshot.covers.size} books' covers and the apps' lookups`
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
