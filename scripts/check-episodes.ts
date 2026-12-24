// Whether each Episode's live page shows its saved Transcript and AI-written
// pieces. Asks Claude for nothing and changes nothing. Logic:
// src/lib/check-episodes.ts.
// Usage: npm run check-episodes
import { feed } from "@/content/feed";
import { site } from "@/content/site";
import { checkEpisodes } from "@/lib/check-episodes";
import { fetchWithTimeout } from "@/lib/download";

checkEpisodes({
  lookUp: () => feed.lookUp(),
  fetch: fetchWithTimeout,
  siteUrl: site.url,
  log: (line) => console.log(line),
}).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  }
);
