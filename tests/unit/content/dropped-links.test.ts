import { droppedLinks } from "@/content/dropped-links";
import { LIVE_FEED_URL, site } from "@/content/site";
import { isDropped } from "@/lib/show-notes";

const dropped = (address: string) => isDropped(address, droppedLinks);

describe("the links the Show notes drop", () => {
  it.each([
    ["the site's own address", "https://jestersprivilegepodcast.com"],
    ["it with www and a query", "http://www.JestersPrivilegePodcast.com/?a=b"],
    ["Instagram", "https://www.instagram.com/jestersprivilegepod/"],
    ["TikTok", "https://www.tiktok.com/@jestersprivilegepod?lang=en"],
    ["LinkedIn", "https://www.linkedin.com/company/jester-s-privilege"],
    [
      "YouTube Shorts",
      "https://www.youtube.com/@TheJestersPrivilegePodcast/shorts",
    ],
    ["YouTube", "https://youtube.com/@thejestersprivilegepodcast"],
    [
      "YouTube by its channel, as the Feed notes' footer has it",
      "https://youtube.com/channel/UC6oBtJOwPJferkFMSgjNDvw/",
    ],
    [
      "Spreaker",
      "https://www.spreaker.com/podcast/jester-s-privilege--7523831",
    ],
    ["Spreaker's older address", "https://www.spreaker.com/show/7523831"],
    [
      "Apple Podcasts in another country, on one Episode",
      "https://podcasts.apple.com/gb/podcast/a-title/id6830338936?i=1000799664730",
    ],
    [
      "Spotify, shared",
      "https://open.spotify.com/show/6a7KnKe6ohzrMGZwJDc5Ti?si=1a2b",
    ],
    [
      "Amazon Music, on one Episode",
      "https://music.amazon.com/podcasts/581f57eb-1503-4a04-b10d-5431bb5029b9/episodes/1/a-title",
    ],
  ])("include %s", (_, address) => {
    expect(dropped(address)).toBe(true);
  });

  // So an account that moves in site.ts can't be forgotten here.
  it("include every address the site itself shows", () => {
    const shown = [
      site.url,
      LIVE_FEED_URL,
      ...Object.values(site.listen),
      ...Object.values(site.social),
    ];
    expect(shown.filter((address) => !dropped(address))).toEqual([]);
  });

  it.each([
    [
      "a book on Amazon's store",
      "https://www.amazon.com/dp/B0C9N1DB9N?plpRedirect=mhFallback&ref=clp_hp_h_pc",
    ],
    [
      "a page inside the site",
      "https://jestersprivilegepodcast.com/episodes/2",
    ],
    ["someone's video on YouTube", "https://www.youtube.com/watch?v=abc123"],
    ["someone else's podcast", "https://open.spotify.com/show/0000000000"],
    [
      "another Instagram account",
      "https://www.instagram.com/jestersprivileged/",
    ],
    [
      "another site naming the show's address",
      "https://example.com/https://jestersprivilegepodcast.com",
    ],
    ["an email address", "mailto:hello@jestersprivilegepodcast.com"],
    ["what isn't an address", "https://"],
  ])("leave out %s", (_, address) => {
    expect(dropped(address)).toBe(false);
  });
});
