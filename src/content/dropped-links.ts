// The links the Show notes leave out of the Feed notes, since the site already
// shows them: its own home page, the show's social accounts, and the show in
// each app (#361). Only the show's own go. Anyone else's link is kept, a sermon
// on YouTube included, and so is one to a page inside the site. An Episode's
// own page on Spotify, YouTube or Spreaker is kept too, as its address doesn't
// say whose it is.
// Each is matched against a link's host and path alone, without "www.", a
// query or a last slash (`isDropped`, src/lib/show-notes.ts).
export const droppedLinks: readonly RegExp[] = [
  /^jestersprivilegepodcast\.com$/i,
  // The socials.
  /^instagram\.com\/jestersprivilegepod(\/|$)/i,
  /^tiktok\.com\/@jestersprivilegepod(\/|$)/i,
  /^linkedin\.com\/company\/jester-s-privilege(\/|$)/i,
  // Where to listen or watch.
  /^spreaker\.com\/(show\/|podcast\/[^/]*--)7523831(\/|$)/i,
  /^podcasts\.apple\.com\/.*\bid6830338936(\/|$)/i,
  /^open\.spotify\.com\/(.*\/)?show\/6a7KnKe6ohzrMGZwJDc5Ti(\/|$)/i,
  /^music\.amazon\.[a-z.]+\/podcasts\/581f57eb-1503-4a04-b10d-5431bb5029b9(\/|$)/i,
  /^((m|music)\.)?youtube\.com\/(@thejestersprivilegepodcast|channel\/UC6oBtJOwPJferkFMSgjNDvw)(\/|$)/i,
];
