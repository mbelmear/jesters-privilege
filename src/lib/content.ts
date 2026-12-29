import type { EpisodeLabels, TimeUnits } from "./format-episode";
import type { Person } from "./people";
import type { SendFailure, SubmissionProblem, SubmissionType } from "./submit";

// Plain data a content file can hold: what findDrafts and validateContent walk.
export type ContentValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly ContentValue[]
  | { readonly [key: string]: ContentValue };

type ContentRecord = { readonly [key: string]: ContentValue };

// Copy still awaiting the Jesters' own words: shown on previews under a DRAFT
// ribbon, and refused by the launch check.
export type Draftable = { readonly draft?: true };

export type Copy = { readonly text: string } & Draftable;

export type Section = {
  readonly title: string;
  readonly paragraphs: readonly string[];
} & Draftable;

export const LISTEN_PLATFORMS = [
  "apple-podcasts",
  "spotify",
  "amazon-music",
  "youtube",
  "rss",
] as const;
export type ListenPlatform = (typeof LISTEN_PLATFORMS)[number];

export const SOCIAL_NETWORKS = [
  "instagram",
  "linkedin",
  "facebook",
  "tiktok",
  "x",
  "youtube-shorts",
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

// Every link is optional: each appears on the site as soon as it's filled in.
export type Site = {
  readonly name: string;
  // The live site's origin: canonical addresses, the sitemap, and link
  // previews are built on it.
  readonly url: string;
  readonly tagline: string;
  readonly description: Copy;
  readonly contactEmail: string;
  readonly listen: { readonly [P in ListenPlatform]?: string };
  readonly social: { readonly [N in SocialNetwork]?: string };
};

export const JESTER_IDS = ["michael", "dan", "aaron"] as const;
export type JesterId = (typeof JESTER_IDS)[number];

// An image file under public/ and its size in pixels. The build makes its
// responsive set (scripts/images.ts), and fails if the size is wrong.
export type ImageFile = {
  readonly src: string;
  readonly width: number;
  readonly height: number;
};

export type Photo = ImageFile & { readonly alt: string };

// A logo in two colorways: teal for the light theme, white for the dark.
export type ThemedImage = {
  readonly light: ImageFile;
  readonly dark: ImageFile;
};

// Text with emphasis, such as a show title set in italics.
export type Inline = string | { readonly em: string };
export type Paragraph = readonly Inline[];

// A missing photo shows the monogram shield; a missing bio, name and role only.
export type Jester = {
  readonly id: JesterId;
  readonly name: string;
  readonly role: "Co-host" | "Producer & Co-host";
  // Two lines for the home page's Meet the Jesters strip.
  readonly summary?: Copy;
  // The full bio on About, in the Jester's own words.
  readonly bio?: { readonly paragraphs: readonly Paragraph[] } & Draftable;
  readonly photo?: Photo;
};

// Fractions of the painting's width and height (0 to 1) to keep in view when
// it's cropped on a phone.
export type FocalPoint = { readonly x: number; readonly y: number };

export type Painting = ImageFile & {
  // The Wikimedia Commons file page recording its public-domain status.
  readonly source: string;
  readonly alt: string;
  readonly focalPoint: FocalPoint;
  readonly placard: {
    readonly artist: string;
    readonly title: string;
    readonly year: string;
    readonly medium: string;
    readonly collection: string;
  };
};

export const ERA_IDS = [
  "holy-fools",
  "medieval-court",
  "renaissance",
  "reformation",
] as const;
export type EraId = (typeof ERA_IDS)[number];

export type Era = {
  readonly id: EraId;
  readonly title: string;
  readonly period: string;
  readonly intro: Section;
  // The painting band that opens the era.
  readonly band: Painting;
};

// One of a Fool's lines, set off as a quotation after a short setup. A line
// the sources give only as legend says so in its setup ("The story goes").
export type Jest = {
  readonly setup: string;
  readonly line: string;
};

// A Fool's story: who they were, in its paragraphs; then any lines of theirs
// the sources record; then a closing paragraph, such as how the story ended
// or, where the painting matters, a sentence on it.
export type Story = Section & {
  readonly jests?: readonly Jest[];
  readonly coda?: string;
};

export type Fool = {
  readonly slug: string;
  readonly name: string;
  // How a hard name is said, in plain English syllables with the stressed one
  // in capitals (STAHN-chik), from the Fools research's pronunciations.
  readonly respelling?: string;
  readonly era: EraId;
  readonly lived: string;
  readonly story: Story;
  readonly painting: Painting;
};

export type Gallery = {
  readonly title: string;
  // What the Gallery holds, above the first era and in link previews.
  readonly intro: Copy;
  readonly eras: readonly Era[];
  readonly fools: readonly Fool[];
  // Why this show wears the motley.
  readonly closing: Section;
};

export type About = {
  readonly title: string;
  // Under the title, and in link previews.
  readonly intro: Copy;
  readonly whyAJester: Section;
  // The line that closes whyAJester: the show is the Jesters' own, and no
  // church stands behind it (the elders' request on #6). It names no church.
  readonly independence: Copy;
  // Over the Jesters' portraits and full bios.
  readonly jestersTitle: string;
  readonly whatWeBelieve: Section;
  readonly howToListen: Section;
};

// A main section of the site. Episodes is listed only once one is published,
// so the coming-soon site never links to an empty archive.
export type NavItem = {
  readonly href: string;
  readonly label: string;
  readonly onlyWithEpisodes?: true;
};

// The frame every page sits in: header, mobile menu, and footer.
export type Shell = {
  readonly logo: {
    // The horizontal wordmark the header shows from the md breakpoint up.
    readonly wordmark: ThemedImage;
    // The icon alone: the header on phones, and the footer.
    readonly icon: ThemedImage;
    // What the wordmark says, for its alt text.
    readonly alt: string;
  };
  readonly skipLink: string;
  readonly homeLink: string;
  readonly navLabel: string;
  readonly nav: readonly NavItem[];
  readonly menu: {
    readonly open: string;
    readonly close: string;
    readonly title: string;
  };
  readonly themeToggle: string;
  readonly player: PlayerCopy;
  readonly footer: {
    // The footer's parts: the site's sections, the show's apps, and its
    // social accounts.
    readonly explore: string;
    readonly listen: string;
    readonly follow: string;
    readonly social: { readonly [N in SocialNetwork]: string };
    readonly contact: string;
    readonly privacyNote: Copy;
    // Crossway's notice for Scripture quoted from the ESV, worded as
    // crossway.org/permissions requires.
    readonly esvNotice: Copy;
    // The ESV API's terms ask for this link on every page that shows its text.
    readonly esvLink: { readonly href: string; readonly label: string };
  };
};

// The persistent player's words, and those of the Play buttons that drive it.
export type PlayerCopy = {
  // Names the docked player for screen readers.
  readonly label: string;
  readonly play: string;
  readonly pause: string;
  // A partly heard Episode offers to carry on, "Resume from 12:34", or to
  // start over.
  readonly resume: string;
  readonly resumeFrom: string;
  readonly startOver: string;
  // Declines the dock's offer to resume, for this visit.
  readonly dismiss: string;
  readonly loading: string;
  readonly skipBack: string;
  readonly skipForward: string;
  readonly speed: string;
  readonly position: string;
  // "12:34 of 45:00", read out for the scrub bar.
  readonly of: string;
  readonly elapsed: string;
  readonly remaining: string;
  readonly expand: string;
  readonly collapse: string;
  // Stops the audio and hides the player, keeping the Episode's place.
  readonly close: string;
  readonly failed: Copy;
};

// The Listen links' copy: the show's "Listen on" buttons on About, and the
// "or listen on" icons under an Episode's Play button.
export type ListenCopy = {
  readonly title: string;
  readonly onEpisode: string;
  readonly platforms: { readonly [P in ListenPlatform]: string };
};

// The home page's own copy; the hero, Jesters, Listen buttons, and microcopy
// it also shows live in their own files.
export type Home = {
  readonly latestEpisode: {
    readonly title: string;
    readonly episode: string;
    readonly bonus: string;
    readonly trailer: string;
    // How an Episode's length reads: "43 min", "1 hr 5 min".
    readonly units: { readonly hours: string; readonly minutes: string };
  };
  readonly gallery: {
    readonly title: string;
    readonly intro: Copy;
    readonly link: Copy;
  };
  readonly jesters: {
    readonly title: string;
    readonly link: string;
  };
};

// The Episode page's own copy. Titles and the Show notes come from the Episode
// feed.
export type EpisodePage = EpisodeLabels & {
  // How an Episode's length reads: "43 min", "1 hr 5 min".
  readonly units: TimeUnits;
  // Beside the Recap, the Chapters, the Show notes and the Book cards: that AI
  // wrote them. Under a Recap that says so, the rest say it
  // in aiNoteAgain's fewer words.
  readonly aiNote: Copy;
  readonly aiNoteAgain: Copy;
  readonly chapters: string;
  readonly showNotes: string;
  // The Book cards: their heading, the words read before a book's title to
  // describe its cover ("Cover of Orthodoxy"), what stands in for a cover, and
  // the credit where one came from Open Library.
  readonly bookCards: {
    readonly title: string;
    readonly coverOf: string;
    readonly noCover: Copy;
    readonly openLibrary: { readonly href: string; readonly label: Copy };
  };
  // The Transcript section: its heading, the button that opens the collapsed
  // preview, the words read before a timestamp ("Play from 4:05"), and the
  // note on who wrote it: a machine, or a machine and then AI.
  readonly transcript: {
    readonly title: string;
    readonly expand: string;
    readonly playFrom: string;
    readonly machineNote: Copy;
    readonly cleanedNote: Copy;
    // Read before a Margin note's reference or name: "Scripture Ephesians
    // 2:8", "Book Christianity and Liberalism", "Person Van Til". In the
    // Show notes, only a screen reader reads them.
    readonly scripture: string;
    readonly book: string;
    readonly person: string;
    // The panel a Scripture Margin note opens: its close button, what it says
    // while the passage comes and when it can't, and its link to the passage
    // on esv.org.
    readonly passage: {
      readonly close: string;
      readonly loading: Copy;
      readonly failed: Copy;
      readonly link: Copy;
    };
    // The Person card a person Margin note opens: its close button, and the
    // word after a Creative Commons photo's credit saying it was changed.
    readonly personCard: {
      readonly close: string;
      readonly cropped: string;
    };
  };
  readonly sequence: {
    readonly label: string;
    readonly previous: string;
    readonly next: string;
  };
  readonly share: {
    readonly button: string;
    readonly copied: Copy;
    readonly failed: Copy;
  };
  // Moment links. Each phrase is read before a time: the box by Share that
  // shares one, "Share from 12:34"; the message the share sheet sends with it,
  // "Listen from 12:34"; and Play on arriving at one, "Play from 12:34".
  readonly moment: {
    readonly shareFrom: Copy;
    readonly shareText: Copy;
    readonly playFrom: Copy;
    // Shown by Play when the link's moment isn't in the Episode.
    readonly bad: Copy;
  };
};

// The Episodes archive's own copy. Its rows read the Episode labels and
// length units from the Episode page's copy, and its featured Episode the
// home page's Latest Episode copy.
export type EpisodesPage = {
  readonly title: string;
  // Under the title, and in link previews.
  readonly intro: Copy;
  // Beside an Episode heard to the end on this device.
  readonly finished: string;
};

// How AI-written Episode text should sound, for the Episode writer's prompts
// (src/lib/episode-writer.ts). No page shows it.
export type VoiceGuide = {
  readonly rules: readonly string[];
  // Passages of the site's final Copy that sound right.
  readonly examples: readonly string[];
} & Draftable;

// Speak Freely: the form's labels, the message for each rule a field can
// break, and what the listener reads once it's sent or if sending fails.
export type SpeakFreelyPage = {
  readonly title: string;
  readonly intro: Copy;
  readonly form: {
    readonly label: string;
    readonly type: {
      readonly label: string;
      readonly options: { readonly [T in SubmissionType]: string };
    };
    readonly message: { readonly label: string };
    readonly name: { readonly label: string; readonly hint: string };
    readonly email: { readonly label: string; readonly hint: string };
    readonly consent: string;
    // The honeypot's label, read by no one but a bot.
    readonly honeypot: string;
    readonly send: string;
    readonly sending: string;
  };
  readonly problems: {
    readonly [P in SubmissionProblem | "unverified"]: Copy;
  };
  readonly failed: { readonly [F in SendFailure]: Copy };
  readonly sent: {
    readonly title: string;
    readonly text: Copy;
    readonly again: string;
  };
  readonly privacyNote: Copy;
};

export type Content = {
  readonly site: Site;
  // Every painting sourced for the site, by id; the Gallery and other pages
  // show them from here.
  readonly paintings: { readonly [id: string]: Painting };
  readonly shell: Shell;
  readonly hero: {
    // The stacked logo with its tagline, above the intro.
    readonly logo: ThemedImage;
    readonly paragraphs: readonly string[];
  };
  readonly home: Home;
  readonly listen: ListenCopy;
  readonly episodePage: EpisodePage;
  readonly episodes: EpisodesPage;
  readonly jesters: readonly Jester[];
  readonly gallery: Gallery;
  readonly about: About;
  readonly speakFreely: SpeakFreelyPage;
  readonly microcopy: { readonly [key: string]: Copy };
  readonly voiceGuide: VoiceGuide;
  // The people behind the Person cards (src/lib/people.ts).
  readonly people: readonly Person[];
};

// Where each piece of draft content sits, as a path such as
// "jesters[dan].bio". List items are named by their id or slug, or a person by
// their name.
export function findDrafts(value: ContentValue): string[] {
  return [...nodes(value)]
    .filter(([, node]) => isRecord(node) && node.draft === true)
    .map(([path]) => path);
}

// Every string the content holds, in order, for the font subsets to cover
// (scripts/fonts.ts).
export function findText(value: ContentValue): string[] {
  return [...nodes(value)]
    .map(([, node]) => node)
    .filter((node) => typeof node === "string");
}

// An image the content shows, with the first place it sits.
export type FoundImage = ImageFile & {
  readonly contentPath: string;
  readonly focalPoint?: FocalPoint;
};

// Every image file the content gives a size for, each once, for the build to
// process. A Person card's picture gives none, being made at its one size
// already (PICTURE, src/lib/people.ts).
// Throws if two places describe the same file differently.
export function findImages(value: ContentValue): FoundImage[] {
  const found = new Map<string, FoundImage>();
  for (const [path, node] of nodes(value)) {
    const image = asImage(path, node);
    if (!image) continue;
    const seen = found.get(image.src);
    if (!seen) {
      found.set(image.src, image);
    } else if (fingerprint(seen) !== fingerprint(image)) {
      throw new Error(
        `Content ${seen.contentPath} and ${path} both show ${image.src} but describe it differently`
      );
    }
  }
  return [...found.values()];
}

function asImage(
  contentPath: string,
  node: ContentValue
): FoundImage | undefined {
  if (!isRecord(node)) return undefined;
  const { src, width, height, focalPoint } = node;
  if (
    typeof src !== "string" ||
    typeof width !== "number" ||
    typeof height !== "number"
  ) {
    return undefined;
  }
  const image = { contentPath, src, width, height };
  if (
    isRecord(focalPoint) &&
    typeof focalPoint.x === "number" &&
    typeof focalPoint.y === "number"
  ) {
    return { ...image, focalPoint: { x: focalPoint.x, y: focalPoint.y } };
  }
  return image;
}

function fingerprint({ src, width, height, focalPoint }: FoundImage): string {
  return JSON.stringify([src, width, height, focalPoint?.x, focalPoint?.y]);
}

// Throws, failing the build, when content breaks a rule, naming where it is
// and the rule; otherwise returns it unchanged.
export function validateContent<C extends Content>(content: C): C {
  for (const [path, value] of nodes(content)) {
    if (typeof value === "string" && value.trim() === "") {
      throw new Error(`Content ${path} is empty`);
    }
    if (isList(value)) assertUniqueNames(path, value);
  }
  const { listen, social } = content.site;
  for (const [path, links] of [
    ["site.listen", listen],
    ["site.social", social],
  ] as const) {
    for (const [name, link] of Object.entries(links)) {
      if (link !== undefined) assertHttpsUrl(`${path}.${name}`, link);
    }
  }
  for (const [id, painting] of Object.entries(content.paintings)) {
    assertPainting(`paintings.${id}`, painting);
  }
  const { eras, fools } = content.gallery;
  for (const era of eras) {
    assertPainting(`gallery.eras[${era.id}].band`, era.band);
  }
  for (const fool of fools) {
    const path = `gallery.fools[${fool.slug}]`;
    if (!eras.some((era) => era.id === fool.era)) {
      throw new Error(
        `Content ${path}.era is "${fool.era}", which isn't one of the Gallery's eras`
      );
    }
    assertPainting(`${path}.painting`, fool.painting);
  }
  for (const { name, picture, sources } of content.people) {
    const path = `people[${name}]`;
    if (picture) assertCommonsPage(`${path}.picture.source`, picture.source);
    for (const [index, { url }] of sources.entries()) {
      assertHttpsUrl(`${path}.sources[${index}].url`, url);
    }
  }
  return content;
}

function assertPainting(path: string, painting: Painting): void {
  const { x, y } = painting.focalPoint;
  if (![x, y].every((fraction) => fraction >= 0 && fraction <= 1)) {
    throw new Error(
      `Content ${path}.focalPoint must lie within the painting (x and y from 0 to 1), not (${x}, ${y})`
    );
  }
  assertCommonsPage(
    `${path}.source`,
    painting.source,
    "its public-domain status"
  );
}

function assertCommonsPage(
  path: string,
  address: string,
  recorded = "its rights"
): void {
  const source = URL.parse(address);
  if (
    source?.protocol !== "https:" ||
    source.hostname !== "commons.wikimedia.org" ||
    !source.pathname.startsWith("/wiki/File:")
  ) {
    throw new Error(
      `Content ${path} must be a Wikimedia Commons file page recording ${recorded}, not "${address}"`
    );
  }
}

// A Jester's id or a Fool's slug names their item, and a Fool's slug their
// address, so two items can't share one. Nor can two people share a full name.
function assertUniqueNames(path: string, items: readonly ContentValue[]): void {
  const seen = new Set<string>();
  for (const [index, item] of items.entries()) {
    const name = itemName(item, index);
    if (seen.has(name)) {
      throw new Error(`Content ${path} has two items named "${name}"`);
    }
    seen.add(name);
  }
}

function assertHttpsUrl(path: string, value: string): void {
  if (URL.parse(value)?.protocol !== "https:") {
    throw new Error(`Content ${path} must be an https URL, not "${value}"`);
  }
}

// Every value in the content, with its path.
function* nodes(
  value: ContentValue,
  path = ""
): Generator<[string, ContentValue]> {
  yield [path, value];
  if (isList(value)) {
    for (const [index, item] of value.entries()) {
      yield* nodes(item, `${path}[${itemName(item, index)}]`);
    }
  } else if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      yield* nodes(child, path ? `${path}.${key}` : key);
    }
  }
}

function itemName(item: ContentValue, index: number): string {
  if (isRecord(item)) {
    const name = item.id ?? item.slug ?? ("aliases" in item ? item.name : null);
    if (typeof name === "string") return name;
  }
  return String(index);
}

function isList(value: ContentValue): value is readonly ContentValue[] {
  return Array.isArray(value);
}

function isRecord(value: ContentValue): value is ContentRecord {
  return typeof value === "object" && value !== null && !isList(value);
}
