import type { Site } from "@/lib/content";

// The show's feed on Spreaker: what deploys build from (src/content/feed.ts)
// and podcast apps subscribe to. Every full Episode needs its Episode number
// set there (docs/deploy.md); check a feed with `npm run try-feed -- <url>`.
export const LIVE_FEED_URL =
  "https://www.spreaker.com/show/7523831/episodes/feed";

// Typed as the record, not its literal values, so a test can swap in other
// links with jest.replaceProperty. All without the share-tracking query strings
// the apps add.
const listen: Site["listen"] = {
  "apple-podcasts":
    "https://podcasts.apple.com/us/podcast/jesters-privilege/id6830338936",
  spotify: "https://open.spotify.com/show/6a7KnKe6ohzrMGZwJDc5Ti",
  "amazon-music":
    "https://music.amazon.com/podcasts/581f57eb-1503-4a04-b10d-5431bb5029b9/jesters-privilege",
  youtube: "https://www.youtube.com/@thejestersprivilegepodcast",
};

const social: Site["social"] = {
  instagram: "https://www.instagram.com/jestersprivilegepod/",
  linkedin: "https://www.linkedin.com/company/jester-s-privilege",
  tiktok: "https://www.tiktok.com/@jestersprivilegepod",
  "youtube-shorts":
    "https://www.youtube.com/@TheJestersPrivilegePodcast/shorts",
};

// Each Listen and social link appears on the site as soon as it's filled in.
export const site = {
  name: "Jester's Privilege",
  url: "https://jestersprivilegepodcast.com",
  tagline: "Theology in the Motley.",
  description: {
    text: "A weekly theology-and-humour podcast from three Jesters who serve the King.",
  },
  // The show's public address: Email Routing forwards it to the show's Gmail,
  // where Submission emails also go (src/worker/adapters.ts).
  contactEmail: "hello@jestersprivilegepodcast.com",
  listen,
  social,
} as const satisfies Site;
